import { createFormulaContext } from './formulaEngine';

export type ValidationOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'matches_regex'
  | 'min_length'
  | 'max_length'
  | 'greater_than'
  | 'greater_or_equal'
  | 'less_than'
  | 'less_or_equal'
  | 'before'
  | 'after'
  | 'on_or_before'
  | 'on_or_after'
  | 'is_empty'
  | 'not_empty'
  | 'is_true'
  | 'is_false'
  | 'is_one_of'
  | 'is_not_one_of'
  | 'in_global_list'
  | 'not_in_global_list'
  | 'is_unique';

export type RuleArchetype = 'VALIDATION' | 'FUNCTION' | 'SCORING';

export interface RuleFunctionParam {
  name: string;
  label?: string;
  type: 'text' | 'number' | 'currency' | 'boolean' | 'date' | 'list';
  required?: boolean;
  defaultValue?: any;
}

export interface RuleFunctionSignature {
  slug?: string;
  inputs: RuleFunctionParam[];
  returnType: 'boolean' | 'number' | 'currency' | 'text' | 'object';
  returnExpression?: string;
}

export interface CallableRuleEntry {
  id: string;
  slug?: string | null;
  name: string;
  ruleType?: RuleArchetype;
  rules: ValidationRule[];
}

export interface CrossRecordValidationContext {
  /** Existing records in the target module for IS_UNIQUE checks */
  existingRecords?: Array<{ id?: string; data?: Record<string, any>; [key: string]: any }>;
  /** Current record ID being edited (excluded from uniqueness collision) */
  currentRecordId?: string;
  /** Related module records keyed by moduleId or slug for EXISTS_IN_MODULE */
  relatedModuleRecords?: Record<string, Array<{ id?: string; data?: Record<string, any>; [key: string]: any }>>;
  /** Parent record fields for PARENT_FIELD checks */
  parentRecord?: Record<string, any> | null;
  /** Registry of callable UDF rules keyed by slug or id */
  callableRules?: Record<string, CallableRuleEntry>;
  /** Internal recursion guard */
  _callDepth?: number;
  _callStack?: string[];
}

export interface ValidationConditionNode {
  id: string;
  type: 'rule' | 'group';
  // For 'group'
  logicalOperator?: 'AND' | 'OR';
  rules?: ValidationConditionNode[];
  // For 'rule'
  fieldId?: string; // field.id or field.name
  operator?: ValidationOperator;
  valueType?: 'literal' | 'field' | 'variable';
  value?: any;
}

export type RuleOutcomeActionType =
  | 'block_save'
  | 'confirm_to_bypass'
  | 'allow_with_notice'
  | 'set_field_values'
  | 'require_approval'
  | 'route_to_queue'
  | 'flag_compliance_audit'
  | 'notify_users'
  | 'trigger_automation'
  | 'invoke_agent';

export interface RuleOutcomeAction {
  id: string;
  type: RuleOutcomeActionType;
  label?: string;
  /** For confirm_to_bypass */
  requireReason?: boolean;
  /** For set_field_values */
  fieldUpdates?: Array<{ fieldId: string; value: any }>;
  /** For require_approval */
  approverRole?: string;
  approvalNote?: string;
  /** For route_to_queue */
  queueId?: string;
  queueName?: string;
  /** For flag_compliance_audit */
  auditTag?: string;
  auditSeverity?: 'low' | 'medium' | 'high' | 'critical';
  /** For notify_users */
  notifyTarget?: 'assignee' | 'role' | 'emails';
  notifyRole?: string;
  notifyEmails?: string;
  notifyMessage?: string;
  /** For trigger_automation */
  automationId?: string;
  automationName?: string;
  /** For invoke_agent */
  agentId?: string;
  agentName?: string;
  agentPrompt?: string;
}

export interface DecisionTableInputCol {
  id: string;
  fieldId: string;
  label?: string;
}

export interface DecisionTableRow {
  id: string;
  /** Map of inputCol.id -> cell matcher expression (e.g. "*", "> 1000", "10..50", "Gold, Platinum", "Approved") */
  conditions: Record<string, string>;
  /** Outcome when this row matches: true = record is valid, false = rule violation */
  valid: boolean;
  severity?: 'error' | 'warning' | 'info';
  enforcement?: 'block' | 'confirm' | 'allow';
  message?: string;
  description?: string;
  /** Structured decision outputs returned when this row matches (e.g. { risk_tier: "High", max_discount: 15 }) */
  outputs?: Record<string, any>;
}

export interface DecisionTableConfig {
  hitPolicy: 'first' | 'collect';
  inputs: DecisionTableInputCol[];
  outputKeys?: string[];
  rows: DecisionTableRow[];
  defaultValid: boolean;
  defaultMessage?: string;
  defaultOutputs?: Record<string, any>;
}

export interface ValidationTestCase {
  id: string;
  name: string;
  data: Record<string, any>;
  expectedValid: boolean;
}

export interface ValidationRule {
  id: string;
  name: string;
  description?: string;
  mode?: 'visual' | 'expression' | 'decision_table';
  conditionTree?: ValidationConditionNode;
  decisionTable?: DecisionTableConfig;
  expression: string;
  errorMessage: string;
  isActive: boolean;
  status?: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  priority?: number;
  stopOnFirstError?: boolean;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  severity?: 'error' | 'warning' | 'info';
  enforcement?: 'block' | 'confirm' | 'allow';
  showBanner?: boolean;
  showInline?: boolean;
  showToast?: boolean;
  bypassMode?: 'none' | 'confirm';
  targetFieldIds?: string[];
  /** Multi-select record lifecycle triggers (replaces single triggerOn; empty = on-demand only) */
  triggers?: Array<'create' | 'update' | 'status_change' | 'delete'>;
  /** Legacy single trigger kept for backwards compatibility */
  triggerOn?: 'always' | 'create' | 'update' | 'delete' | 'status_change' | 'on_demand';
  targetStatus?: string;
  sweepSchedule?: 'off' | 'daily' | 'weekly' | 'monthly';
  ruleType?: RuleArchetype;
  functionSignature?: RuleFunctionSignature;
  exemptRoles?: string[];
  testCases?: ValidationTestCase[];
  /** Composable actions executed when the rule passes */
  onPassActions?: RuleOutcomeAction[];
  /** Composable actions executed when the rule fails */
  onFailActions?: RuleOutcomeAction[];
  /** Default structured decision outputs when rule passes */
  passOutputs?: Record<string, any>;
  /** Default structured decision outputs when rule fails */
  failOutputs?: Record<string, any>;
  /** Require a justification note when enforcement === 'confirm' */
  requireBypassReason?: boolean;
}

export interface RuleEvaluationTraceStep {
  step: string;
  detail: string;
  passed: boolean;
  resolvedValue?: any;
}

export interface RuleEvaluationTraceResult {
  valid: boolean;
  error?: string;
  resolvedFields: Record<string, any>;
  steps: RuleEvaluationTraceStep[];
  matchedRowId?: string;
  overrideMessage?: string;
  overrideSeverity?: 'error' | 'warning' | 'info';
  overrideEnforcement?: 'block' | 'confirm' | 'allow';
  outputs?: Record<string, any>;
  triggeredActions?: RuleOutcomeAction[];
}

const MAX_EXPRESSION_LENGTH = 4000;
const MAX_AST_DEPTH = 50;
const MAX_REGEX_LENGTH = 200;

const UNSAFE_REGEX_PATTERNS = [
  /\([^)]*[+*][^)]*\)[+*]/, // nested quantifiers like (a+)+
  /\([^)]*\|[^)]*\)[+*]{2,}/, // alternation with stacked quantifiers
];

const FORBIDDEN_IDENTIFIERS = new Set([
  'constructor',
  '__proto__',
  'prototype',
  'process',
  'global',
  'globalThis',
  'window',
  'document',
  'Function',
  'eval',
  'require',
  'module',
  'exports',
  'import',
  'fetch',
  'XMLHttpRequest',
]);

const isSafeRegex = (pattern: string): boolean => {
  if (!pattern || pattern.length > MAX_REGEX_LENGTH) return false;
  return !UNSAFE_REGEX_PATTERNS.some((rx) => rx.test(pattern));
};

const extractListEntryValues = (entries: any[]): string[] => {
  if (!Array.isArray(entries)) return [];
  const vals: string[] = [];
  for (const item of entries) {
    if (item === null || item === undefined) continue;
    if (typeof item === 'string' || typeof item === 'number') {
      vals.push(String(item).trim().toLowerCase());
    } else if (typeof item === 'object') {
      const candidates = [
        item.value,
        item.code,
        item.label,
        item.name,
        item.id,
        item.data?.value,
        item.data?.code,
        item.data?.label,
        item.data?.name,
      ];
      for (const c of candidates) {
        if (c !== undefined && c !== null && String(c).trim() !== '') {
          vals.push(String(c).trim().toLowerCase());
        }
      }
    }
  }
  return vals;
};

const createSafeRuleContext = (
  globalListData: Record<string, any[]> = {},
  crossRecordContext?: CrossRecordValidationContext
): Record<string, (...args: any[]) => any> => {
  const base = createFormulaContext({
    getGlobalListItems: (name: string) => {
      if (!name) return [];
      if (globalListData[name]) return globalListData[name];
      const lower = name.toLowerCase();
      const matchedKey = Object.keys(globalListData).find((k) => k.toLowerCase() === lower);
      return matchedKey ? globalListData[matchedKey] : [];
    },
  });

  // Remove FILTER and MAP from base context because they internally invoke new Function
  const { FILTER: _f, MAP: _m, ...safeBase } = base as Record<string, any>;

  return {
    ...safeBase,
    COUNT: (...args: any[]) => {
      if (args.length === 1 && Array.isArray(args[0])) return args[0].length;
      return args.filter((a) => a !== null && a !== undefined && a !== '').length;
    },
    CONTAINS_CI: (haystack: any, needle: any) =>
      String(haystack ?? '').toLowerCase().includes(String(needle ?? '').toLowerCase()),
    STARTS_WITH: (haystack: any, prefix: any) =>
      String(haystack ?? '').toLowerCase().startsWith(String(prefix ?? '').toLowerCase()),
    ENDS_WITH: (haystack: any, suffix: any) =>
      String(haystack ?? '').toLowerCase().endsWith(String(suffix ?? '').toLowerCase()),
    REGEX_MATCH: (value: any, pattern: any) => {
      const pat = String(pattern ?? '');
      if (!isSafeRegex(pat)) {
        throw new Error('Regex pattern is too complex or exceeds safety limits.');
      }
      try {
        return new RegExp(pat).test(String(value ?? ''));
      } catch {
        throw new Error('Invalid regular expression pattern.');
      }
    },
    IN_LIST: (value: any, list: any) => {
      const arr = Array.isArray(list)
        ? list
        : String(list ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      const target = String(value ?? '').trim().toLowerCase();
      return arr.some((item) => String(item ?? '').trim().toLowerCase() === target);
    },
    IN_GLOBAL_LIST: (value: any, listName: any) => {
      const key = String(listName ?? '').trim();
      if (!key) return false;
      const entries =
        globalListData[key] ||
        globalListData[Object.keys(globalListData).find((k) => k.toLowerCase() === key.toLowerCase()) || ''] ||
        [];
      const allowed = extractListEntryValues(entries);
      return allowed.includes(String(value ?? '').trim().toLowerCase());
    },
    NOT_IN_GLOBAL_LIST: (value: any, listName: any) => {
      const key = String(listName ?? '').trim();
      if (!key) return true;
      const entries =
        globalListData[key] ||
        globalListData[Object.keys(globalListData).find((k) => k.toLowerCase() === key.toLowerCase()) || ''] ||
        [];
      const allowed = extractListEntryValues(entries);
      return !allowed.includes(String(value ?? '').trim().toLowerCase());
    },
    IS_UNIQUE: (fieldKey: any, value: any) => {
      const rawVal = String(value ?? '').trim().toLowerCase();
      if (!rawVal) return true;
      const records = crossRecordContext?.existingRecords;
      if (!Array.isArray(records) || records.length === 0) return true;
      const fKey = String(fieldKey ?? '').trim();
      const currentId = crossRecordContext?.currentRecordId;
      return !records.some((rec) => {
        if (currentId && rec?.id && String(rec.id) === String(currentId)) return false;
        const d = rec?.data && typeof rec.data === 'object' ? rec.data : rec;
        const other = d?.[fKey];
        return other !== undefined && other !== null && String(other).trim().toLowerCase() === rawVal;
      });
    },
    EXISTS_IN_MODULE: (value: any, moduleKey: any, fieldKey: any) => {
      const rawVal = String(value ?? '').trim().toLowerCase();
      if (!rawVal) return false;
      const map = crossRecordContext?.relatedModuleRecords;
      if (!map) return true;
      const mKey = String(moduleKey ?? '').trim();
      const records =
        map[mKey] ||
        map[Object.keys(map).find((k) => k.toLowerCase() === mKey.toLowerCase()) || ''] ||
        [];
      const fKey = String(fieldKey ?? 'id').trim();
      return records.some((rec) => {
        const d = rec?.data && typeof rec.data === 'object' ? rec.data : rec;
        const candidate = d?.[fKey] ?? rec?.[fKey];
        return candidate !== undefined && candidate !== null && String(candidate).trim().toLowerCase() === rawVal;
      });
    },
    PARENT_FIELD: (fieldKey: any) => {
      const parent = crossRecordContext?.parentRecord;
      if (!parent || typeof parent !== 'object') return null;
      const fKey = String(fieldKey ?? '').trim();
      return parent[fKey] ?? parent.data?.[fKey] ?? null;
    },

    // --- Composable UDF Rule Calls ---
    RULE: (slugOrId: any, ...args: any[]) => {
      const key = String(slugOrId ?? '').trim();
      if (!key) return null;
      const res = invokeCallableRuleFromContext(key, args, globalListData, crossRecordContext);
      return res.result;
    },
    RULE_OUTPUT: (slugOrId: any, outputKey: any, ...args: any[]) => {
      const key = String(slugOrId ?? '').trim();
      const outKey = String(outputKey ?? '').trim();
      if (!key || !outKey) return null;
      const res = invokeCallableRuleFromContext(key, args, globalListData, crossRecordContext);
      return res.outputs?.[outKey] ?? null;
    },

    // --- Financial & Pricing ---
    CLAMP: (val: any, min: any, max: any) => {
      const n = Number(val);
      if (isNaN(n)) return Number(min) || 0;
      return Math.min(Number(max), Math.max(Number(min), n));
    },
    BETWEEN: (val: any, min: any, max: any) => {
      const n = Number(val);
      if (isNaN(n)) return false;
      return n >= Number(min) && n <= Number(max);
    },
    MARGIN: (revenue: any, cost: any) => {
      const rev = Number(revenue);
      const c = Number(cost);
      if (!rev || isNaN(rev) || isNaN(c)) return 0;
      return Number((((rev - c) / rev) * 100).toFixed(2));
    },
    MARKUP: (cost: any, pct: any) => {
      const c = Number(cost);
      const p = Number(pct);
      if (isNaN(c) || isNaN(p)) return 0;
      return Number((c * (1 + p / 100)).toFixed(2));
    },
    TAX: (amount: any, ratePct: any = 10) => {
      const a = Number(amount);
      const r = Number(ratePct);
      if (isNaN(a) || isNaN(r)) return 0;
      return Number((a * (r / 100)).toFixed(2));
    },
    EX_TAX: (gross: any, ratePct: any = 10) => {
      const g = Number(gross);
      const r = Number(ratePct);
      if (isNaN(g) || isNaN(r) || r <= -100) return 0;
      return Number((g / (1 + r / 100)).toFixed(2));
    },
    PMT: (ratePerPeriod: any, periods: any, principal: any) => {
      const r = Number(ratePerPeriod);
      const n = Number(periods);
      const p = Number(principal);
      if (!n || isNaN(n) || isNaN(p)) return 0;
      if (!r) return Number((p / n).toFixed(2));
      const factor = Math.pow(1 + r, n);
      return Number(((p * r * factor) / (factor - 1)).toFixed(2));
    },
    TIERED_RATE: (amount: any, brackets: any) => {
      const total = Number(amount);
      if (isNaN(total) || total <= 0 || !Array.isArray(brackets)) return 0;
      let remaining = total;
      let prevCap = 0;
      let accrued = 0;
      for (const b of brackets) {
        if (!Array.isArray(b) || b.length < 2) continue;
        const cap = b[0] === null || b[0] === undefined ? Infinity : Number(b[0]);
        const rate = Number(b[1]);
        const slice = Math.max(0, Math.min(remaining, cap - prevCap));
        accrued += slice * rate;
        remaining -= slice;
        prevCap = cap;
        if (remaining <= 0) break;
      }
      return Number(accrued.toFixed(2));
    },

    // --- Business Calendar & SLA ---
    BUSINESS_DAYS_BETWEEN: (d1: any, d2: any) => {
      if (!d1 || !d2) return 0;
      const start = new Date(d1);
      const end = new Date(d2);
      if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
      const sign = end >= start ? 1 : -1;
      const cur = new Date(Math.min(start.getTime(), end.getTime()));
      const last = new Date(Math.max(start.getTime(), end.getTime()));
      let days = 0;
      let guard = 0;
      while (cur < last && guard < 3660) {
        cur.setDate(cur.getDate() + 1);
        const dow = cur.getDay();
        if (dow !== 0 && dow !== 6) days++;
        guard++;
      }
      return days * sign;
    },
    IS_WEEKEND: (d: any) => {
      if (!d) return false;
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return false;
      const dow = dt.getDay();
      return dow === 0 || dow === 6;
    },
    DAY_OF_WEEK: (d: any) => {
      if (!d) return 0;
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return 0;
      const dow = dt.getDay();
      return dow === 0 ? 7 : dow; // 1=Mon .. 7=Sun
    },
    AGE_YEARS: (dob: any) => {
      if (!dob) return 0;
      const b = new Date(dob);
      if (isNaN(b.getTime())) return 0;
      const now = new Date();
      let age = now.getFullYear() - b.getFullYear();
      const m = now.getMonth() - b.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
      return age;
    },
    IS_EXPIRED: (d: any) => {
      if (!d) return false;
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return false;
      return dt.getTime() < Date.now();
    },
    DAYS_UNTIL: (d: any) => {
      if (!d) return 0;
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return 0;
      return Math.ceil((dt.getTime() - Date.now()) / 86_400_000);
    },
    DAYS_SINCE: (d: any) => {
      if (!d) return 0;
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return 0;
      return Math.floor((Date.now() - dt.getTime()) / 86_400_000);
    },
    FISCAL_QUARTER: (d: any, startMonth: any = 7) => {
      const dt = d ? new Date(d) : new Date();
      if (isNaN(dt.getTime())) return 'Q1';
      const sm = Math.max(1, Math.min(12, Number(startMonth) || 7));
      const month = dt.getMonth() + 1;
      const offset = (month - sm + 12) % 12;
      return `Q${Math.floor(offset / 3) + 1}`;
    },

    // --- Identity & Format Validators ---
    IS_EMAIL: (v: any) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v ?? '').trim()),
    IS_URL: (v: any) => /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(String(v ?? '').trim()),
    IS_PHONE: (v: any) => /^[+]?[0-9\s\-()]{7,20}$/.test(String(v ?? '').trim()),
    IS_NUMERIC: (v: any) => v !== '' && v !== null && v !== undefined && !isNaN(Number(v)),
    IS_ALPHA: (v: any) => /^[A-Za-z\s]+$/.test(String(v ?? '').trim()),
    IS_VALID_ABN: (v: any) => {
      const digits = String(v ?? '').replace(/\D/g, '');
      if (digits.length !== 11) return false;
      const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
      let sum = 0;
      for (let i = 0; i < 11; i++) {
        const d = Number(digits[i]) - (i === 0 ? 1 : 0);
        sum += d * weights[i];
      }
      return sum % 89 === 0;
    },
    IS_VALID_LUHN: (v: any) => {
      const digits = String(v ?? '').replace(/\D/g, '');
      if (digits.length < 2) return false;
      let sum = 0;
      let alt = false;
      for (let i = digits.length - 1; i >= 0; i--) {
        let n = Number(digits[i]);
        if (alt) {
          n *= 2;
          if (n > 9) n -= 9;
        }
        sum += n;
        alt = !alt;
      }
      return sum % 10 === 0;
    },
    MASK: (v: any, visibleEnd: any = 4) => {
      const s = String(v ?? '');
      const keep = Math.max(0, Number(visibleEnd) || 4);
      if (s.length <= keep) return s;
      return '*'.repeat(s.length - keep) + s.slice(-keep);
    },

    // --- Scoring & Statistics ---
    WEIGHTED_SUM: (...args: any[]) => {
      let total = 0;
      if (args.length === 2 && Array.isArray(args[0]) && Array.isArray(args[1])) {
        const len = Math.min(args[0].length, args[1].length);
        for (let i = 0; i < len; i++) {
          const v = Number(args[0][i]);
          const w = Number(args[1][i]);
          if (!isNaN(v) && !isNaN(w)) total += v * w;
        }
        return Number(total.toFixed(4));
      }
      for (let i = 0; i + 1 < args.length; i += 2) {
        const v = Number(args[i]);
        const w = Number(args[i + 1]);
        if (!isNaN(v) && !isNaN(w)) total += v * w;
      }
      return Number(total.toFixed(4));
    },
    MEDIAN: (...args: any[]) => {
      const nums = args
        .flat()
        .map(Number)
        .filter((n) => !isNaN(n))
        .sort((a, b) => a - b);
      if (nums.length === 0) return 0;
      const mid = Math.floor(nums.length / 2);
      return nums.length % 2 !== 0 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
    },
    COALESCE_ZERO: (v: any) => {
      const n = Number(v);
      return v === null || v === undefined || v === '' || isNaN(n) ? 0 : n;
    },

    // --- Line-Item & Text Helpers ---
    SUM_WHERE: (items: any, sumField: any, filterField?: any, filterVal?: any) => {
      if (!Array.isArray(items)) return 0;
      return items.reduce((acc, item) => {
        if (!item || typeof item !== 'object') return acc;
        if (filterField && String(item[filterField] ?? '').toLowerCase() !== String(filterVal ?? '').toLowerCase()) {
          return acc;
        }
        const n = Number(item[sumField]);
        return acc + (isNaN(n) ? 0 : n);
      }, 0);
    },
    COUNT_WHERE: (items: any, filterField?: any, filterVal?: any) => {
      if (!Array.isArray(items)) return 0;
      if (!filterField) return items.length;
      return items.filter(
        (item) => item && typeof item === 'object' && String(item[filterField] ?? '').toLowerCase() === String(filterVal ?? '').toLowerCase()
      ).length;
    },
    ANY_MATCH: (items: any, field: any, expected: any) => {
      if (!Array.isArray(items)) return false;
      return items.some(
        (item) => item && typeof item === 'object' && String(item[field] ?? '').toLowerCase() === String(expected ?? '').toLowerCase()
      );
    },
    ALL_MATCH: (items: any, field: any, expected: any) => {
      if (!Array.isArray(items) || items.length === 0) return false;
      return items.every(
        (item) => item && typeof item === 'object' && String(item[field] ?? '').toLowerCase() === String(expected ?? '').toLowerCase()
      );
    },
    SPLIT: (text: any, sep: any = ',') => String(text ?? '').split(String(sep ?? ',')).map((s) => s.trim()),
    CONTAINS_ANY: (text: any, needles: any) => {
      const hay = String(text ?? '').toLowerCase();
      const arr = Array.isArray(needles) ? needles : String(needles ?? '').split(',');
      return arr.some((n) => {
        const needle = String(n ?? '').trim().toLowerCase();
        return needle.length > 0 && hay.includes(needle);
      });
    },
  };
};

const MAX_UDF_DEPTH = 5;

function invokeCallableRuleFromContext(
  slugOrId: string,
  args: any[],
  globalListData: Record<string, any[]>,
  crossRecordContext?: CrossRecordValidationContext
): { result: any; outputs?: Record<string, any>; valid: boolean } {
  const depth = (crossRecordContext?._callDepth ?? 0) + 1;
  if (depth > MAX_UDF_DEPTH) {
    throw new Error(`Rule call depth limit (${MAX_UDF_DEPTH}) exceeded while calling "${slugOrId}".`);
  }
  const stack = crossRecordContext?._callStack || [];
  if (stack.includes(slugOrId.toLowerCase())) {
    throw new Error(`Circular rule call detected for "${slugOrId}".`);
  }

  const registry = crossRecordContext?.callableRules;
  if (!registry) return { result: null, valid: true };

  const entry =
    registry[slugOrId] ||
    registry[Object.keys(registry).find((k) => k.toLowerCase() === slugOrId.toLowerCase()) || ''];
  if (!entry || !Array.isArray(entry.rules) || entry.rules.length === 0) {
    return { result: null, valid: true };
  }

  const nextCtx: CrossRecordValidationContext = {
    ...crossRecordContext,
    _callDepth: depth,
    _callStack: [...stack, slugOrId.toLowerCase()],
  };

  return evaluateCallableRule(entry.rules[0], args, globalListData, nextCtx);
}

/**
 * Evaluates a Callable Rule (UDF) with either positional args array or named inputs object.
 * Returns { result, outputs, valid, trace }.
 */
export const evaluateCallableRule = (
  rule: ValidationRule,
  inputsOrArgs: Record<string, any> | any[],
  globalListData: Record<string, any[]> = {},
  crossRecordContext?: CrossRecordValidationContext
): {
  result: any;
  outputs?: Record<string, any>;
  valid: boolean;
  trace: RuleEvaluationTraceResult;
} => {
  const sig = rule.functionSignature;
  const params = sig?.inputs || [];
  const data: Record<string, any> = {};

  if (Array.isArray(inputsOrArgs)) {
    params.forEach((p, idx) => {
      const val = inputsOrArgs[idx] !== undefined ? inputsOrArgs[idx] : p.defaultValue;
      data[p.name] = val;
    });
  } else if (inputsOrArgs && typeof inputsOrArgs === 'object') {
    params.forEach((p) => {
      data[p.name] = inputsOrArgs[p.name] !== undefined ? inputsOrArgs[p.name] : p.defaultValue;
    });
    Object.assign(data, inputsOrArgs);
  }

  const syntheticFields = params.map((p) => ({
    id: p.name,
    name: p.name,
    label: p.label || p.name,
    type: p.type,
  }));

  // If scalar returnExpression OR expression-mode UDF formula is configured, evaluate directly for raw scalar value
  const scalarExpr =
    (sig?.returnExpression && sig.returnExpression.trim()) ||
    (rule.mode === 'expression' && rule.expression && rule.expression.trim()) ||
    '';

  if (scalarExpr) {
    try {
      const { logic, resolvedFields, boundValues } = substitutePlaceholders(scalarExpr, data, syntheticFields);
      const val = safeEvaluateExpression(logic, globalListData, crossRecordContext, boundValues);
      return {
        result: val,
        returnValue: val,
        outputs: { value: val },
        valid: Boolean(val),
        trace: {
          valid: Boolean(val),
          resolvedFields,
          steps: [{ step: 'Return Expression', detail: `${scalarExpr} → ${JSON.stringify(val)}`, passed: true }],
          outputs: { value: val },
        },
      };
    } catch (err: any) {
      return {
        result: null,
        returnValue: null,
        valid: false,
        trace: {
          valid: false,
          error: err?.message || 'UDF evaluation error',
          resolvedFields: data,
          steps: [{ step: 'Error', detail: err?.message || 'Unknown error', passed: false }],
        },
      };
    }
  }

  const trace = evaluateRuleWithTrace(rule, data, syntheticFields, globalListData, crossRecordContext);
  const scalarFallback =
    trace.outputs && Object.keys(trace.outputs).length === 1
      ? Object.values(trace.outputs)[0]
      : trace.outputs && Object.keys(trace.outputs).length > 1
        ? trace.outputs
        : trace.valid;

  return {
    result: scalarFallback,
    returnValue: scalarFallback,
    outputs: trace.outputs,
    valid: trace.valid,
    trace,
  };
};

// ============================================================================
// SAFE RECURSIVE-DESCENT EXPRESSION PARSER & EVALUATOR (Zero eval/new Function)
// ============================================================================

type TokenType = 'NUMBER' | 'STRING' | 'BOOLEAN' | 'NULL' | 'IDENT' | 'OP' | 'PUNC' | 'EOF';

interface Token {
  type: TokenType;
  value: any;
  pos: number;
}

const MULTI_CHAR_OPS = ['===', '!==', '==', '!=', '<=', '>=', '&&', '||', '??'];
const SINGLE_CHAR_OPS = new Set(['<', '>', '!', '+', '-', '*', '/', '%', '?', ':']);
const PUNCTUATION = new Set(['(', ')', '[', ']', ',']);

/**
 * Normalizes legacy auto-compiled JS snippets (created by older VisualRuleBuilder versions)
 * into safe whitelisted function calls without enabling arbitrary property/method access.
 */
const normalizeLegacyCompiledExpression = (expr: string): string => {
  let out = expr;
  // Legacy: !String(lhs ?? "").toLowerCase().includes(String(rhs ?? "").toLowerCase())
  out = out.replace(
    /!\s*String\(([^)]+?)\s*\?\?\s*""\)\.toLowerCase\(\)\.includes\(String\(([^)]+?)\s*\?\?\s*""\)\.toLowerCase\(\)\)/g,
    'NOT(CONTAINS_CI($1, $2))'
  );
  // Legacy: String(lhs ?? "").toLowerCase().includes(String(rhs ?? "").toLowerCase())
  out = out.replace(
    /String\(([^)]+?)\s*\?\?\s*""\)\.toLowerCase\(\)\.includes\(String\(([^)]+?)\s*\?\?\s*""\)\.toLowerCase\(\)\)/g,
    'CONTAINS_CI($1, $2)'
  );
  // Legacy: String(lhs ?? "").toLowerCase().startsWith(...)
  out = out.replace(
    /String\(([^)]+?)\s*\?\?\s*""\)\.toLowerCase\(\)\.startsWith\(String\(([^)]+?)\s*\?\?\s*""\)\.toLowerCase\(\)\)/g,
    'STARTS_WITH($1, $2)'
  );
  // Legacy: String(lhs ?? "").toLowerCase().endsWith(...)
  out = out.replace(
    /String\(([^)]+?)\s*\?\?\s*""\)\.toLowerCase\(\)\.endsWith\(String\(([^)]+?)\s*\?\?\s*""\)\.toLowerCase\(\)\)/g,
    'ENDS_WITH($1, $2)'
  );
  // Legacy: String(lhs ?? "").length
  out = out.replace(/String\(([^)]+?)\s*\?\?\s*""\)\.length/g, 'LEN($1)');
  // Legacy: new RegExp(rhs).test(String(lhs ?? ""))
  out = out.replace(
    /new\s+RegExp\(([^)]+)\)\.test\(String\(([^)]+?)\s*\?\?\s*""\)\)/g,
    'REGEX_MATCH($2, $1)'
  );
  // Legacy: ![...].includes(lhs)
  out = out.replace(/!\s*(\[[^\]]*\])\.includes\(([^)]+)\)/g, 'NOT(IN_LIST($2, $1))');
  // Legacy: [...].includes(lhs)
  out = out.replace(/(\[[^\]]*\])\.includes\(([^)]+)\)/g, 'IN_LIST($2, $1)');
  return out;
};

const tokenizeExpression = (input: string): Token[] => {
  if (input.length > MAX_EXPRESSION_LENGTH) {
    throw new Error(`Expression exceeds maximum allowed length (${MAX_EXPRESSION_LENGTH} characters).`);
  }

  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // String literals
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i++;
      let str = '';
      let closed = false;
      while (i < input.length) {
        const c = input[i];
        if (c === '\\' && i + 1 < input.length) {
          const next = input[i + 1];
          if (next === 'n') str += '\n';
          else if (next === 't') str += '\t';
          else if (next === 'r') str += '\r';
          else str += next;
          i += 2;
          continue;
        }
        if (c === quote) {
          i++;
          closed = true;
          break;
        }
        str += c;
        i++;
      }
      if (!closed) {
        throw new Error('Unclosed string literal');
      }
      tokens.push({ type: 'STRING', value: str, pos: start });
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < input.length && /[0-9]/.test(input[i + 1]))) {
      const start = i;
      let numStr = '';
      let hasDot = false;
      while (i < input.length && (/[0-9]/.test(input[i]) || (input[i] === '.' && !hasDot))) {
        if (input[i] === '.') hasDot = true;
        numStr += input[i++];
      }
      tokens.push({ type: 'NUMBER', value: Number(numStr), pos: start });
      continue;
    }

    // Multi-char operators
    let matchedMulti = false;
    for (const op of MULTI_CHAR_OPS) {
      if (input.startsWith(op, i)) {
        tokens.push({ type: 'OP', value: op, pos: i });
        i += op.length;
        matchedMulti = true;
        break;
      }
    }
    if (matchedMulti) continue;

    // Single '=' treated as '=='
    if (ch === '=') {
      tokens.push({ type: 'OP', value: '==', pos: i });
      i++;
      continue;
    }

    // Single-char operators
    if (SINGLE_CHAR_OPS.has(ch)) {
      tokens.push({ type: 'OP', value: ch, pos: i });
      i++;
      continue;
    }

    // Punctuation
    if (PUNCTUATION.has(ch)) {
      tokens.push({ type: 'PUNC', value: ch, pos: i });
      i++;
      continue;
    }

    // Identifiers & keywords
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      let ident = '';
      while (i < input.length && /[A-Za-z0-9_]/.test(input[i])) {
        ident += input[i++];
      }
      if (FORBIDDEN_IDENTIFIERS.has(ident)) {
        throw new Error(`Disallowed identifier "${ident}" in expression.`);
      }
      if (ident === 'true') {
        tokens.push({ type: 'BOOLEAN', value: true, pos: start });
      } else if (ident === 'false') {
        tokens.push({ type: 'BOOLEAN', value: false, pos: start });
      } else if (ident === 'null' || ident === 'undefined') {
        tokens.push({ type: 'NULL', value: null, pos: start });
      } else {
        tokens.push({ type: 'IDENT', value: ident, pos: start });
      }
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i}`);
  }

  tokens.push({ type: 'EOF', value: null, pos: input.length });
  return tokens;
};

class SafeExpressionParser {
  private tokens: Token[];
  private pos = 0;
  private depth = 0;
  private context: Record<string, (...args: any[]) => any>;

  constructor(tokens: Token[], context: Record<string, (...args: any[]) => any>) {
    this.tokens = tokens;
    this.context = context;
  }

  private peek(): Token {
    return this.tokens[this.pos] || { type: 'EOF', value: null, pos: -1 };
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private expectPunc(ch: string) {
    const t = this.peek();
    if (t.type !== 'PUNC' || t.value !== ch) {
      throw new Error(`Expected "${ch}" near position ${t.pos}`);
    }
    this.consume();
  }

  private enter(): void {
    this.depth++;
    if (this.depth > MAX_AST_DEPTH) {
      throw new Error('Expression nesting depth exceeds safety limit.');
    }
  }

  private leave(): void {
    this.depth--;
  }

  public parse(): any {
    const val = this.parseTernary();
    if (this.peek().type !== 'EOF') {
      throw new Error(`Unexpected token "${this.peek().value}" near position ${this.peek().pos}`);
    }
    return val;
  }

  private parseTernary(): any {
    this.enter();
    try {
      const cond = this.parseNullish();
      if (this.peek().type === 'OP' && this.peek().value === '?') {
        this.consume();
        const trueVal = this.parseTernary();
        if (this.peek().type !== 'OP' || this.peek().value !== ':') {
          throw new Error('Expected ":" in ternary expression');
        }
        this.consume();
        const falseVal = this.parseTernary();
        return cond ? trueVal : falseVal;
      }
      return cond;
    } finally {
      this.leave();
    }
  }

  private parseNullish(): any {
    let left = this.parseOr();
    while (this.peek().type === 'OP' && this.peek().value === '??') {
      this.consume();
      const right = this.parseOr();
      left = left !== null && left !== undefined ? left : right;
    }
    return left;
  }

  private parseOr(): any {
    let left = this.parseAnd();
    while (this.peek().type === 'OP' && this.peek().value === '||') {
      this.consume();
      const right = this.parseAnd();
      left = Boolean(left) || Boolean(right);
    }
    return left;
  }

  private parseAnd(): any {
    let left = this.parseEquality();
    while (this.peek().type === 'OP' && this.peek().value === '&&') {
      this.consume();
      const right = this.parseEquality();
      left = Boolean(left) && Boolean(right);
    }
    return left;
  }

  private parseEquality(): any {
    let left = this.parseRelational();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '==' ||
        this.peek().value === '!=' ||
        this.peek().value === '===' ||
        this.peek().value === '!==')
    ) {
      const op = this.consume().value;
      const right = this.parseRelational();
      if (op === '==') left = left == right; // eslint-disable-line eqeqeq
      else if (op === '!=') left = left != right; // eslint-disable-line eqeqeq
      else if (op === '===') left = left === right;
      else if (op === '!==') left = left !== right;
    }
    return left;
  }

  private parseRelational(): any {
    let left = this.parseAdditive();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '<' ||
        this.peek().value === '<=' ||
        this.peek().value === '>' ||
        this.peek().value === '>=')
    ) {
      const op = this.consume().value;
      const right = this.parseAdditive();
      if (op === '<') left = left < right;
      else if (op === '<=') left = left <= right;
      else if (op === '>') left = left > right;
      else if (op === '>=') left = left >= right;
    }
    return left;
  }

  private parseAdditive(): any {
    let left = this.parseMultiplicative();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMultiplicative();
      if (op === '+') left = typeof left === 'string' || typeof right === 'string' ? String(left ?? '') + String(right ?? '') : Number(left) + Number(right);
      else left = Number(left) - Number(right);
    }
    return left;
  }

  private parseMultiplicative(): any {
    let left = this.parseUnary();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%')
    ) {
      const op = this.consume().value;
      const right = this.parseUnary();
      if (op === '*') left = Number(left) * Number(right);
      else if (op === '/') left = Number(right) === 0 ? 0 : Number(left) / Number(right);
      else left = Number(right) === 0 ? 0 : Number(left) % Number(right);
    }
    return left;
  }

  private parseUnary(): any {
    if (this.peek().type === 'OP' && (this.peek().value === '!' || this.peek().value === '-' || this.peek().value === '+')) {
      const op = this.consume().value;
      const val = this.parseUnary();
      if (op === '!') return !val;
      if (op === '-') return -Number(val);
      return Number(val);
    }
    return this.parsePrimary();
  }

  private parsePrimary(): any {
    const t = this.peek();

    if (t.type === 'NUMBER' || t.type === 'STRING' || t.type === 'BOOLEAN' || t.type === 'NULL') {
      this.consume();
      return t.value;
    }

    // Parenthesized expression
    if (t.type === 'PUNC' && t.value === '(') {
      this.consume();
      const val = this.parseTernary();
      this.expectPunc(')');
      return val;
    }

    // Array literal
    if (t.type === 'PUNC' && t.value === '[') {
      this.consume();
      const items: any[] = [];
      if (!(this.peek().type === 'PUNC' && this.peek().value === ']')) {
        items.push(this.parseTernary());
        while (this.peek().type === 'PUNC' && this.peek().value === ',') {
          this.consume();
          items.push(this.parseTernary());
        }
      }
      this.expectPunc(']');
      return items;
    }

    // Function call
    if (t.type === 'IDENT') {
      const ident = this.consume().value;
      if (this.peek().type === 'PUNC' && this.peek().value === '(') {
        this.consume();
        const args: any[] = [];
        if (!(this.peek().type === 'PUNC' && this.peek().value === ')')) {
          args.push(this.parseTernary());
          while (this.peek().type === 'PUNC' && this.peek().value === ',') {
            this.consume();
            args.push(this.parseTernary());
          }
        }
        this.expectPunc(')');

        const fn = this.context[ident] || this.context[ident.toUpperCase()];
        if (typeof fn !== 'function') {
          throw new Error(`Unknown function "${ident}"`);
        }
        return fn(...args);
      }
      // Bound complex values (e.g. repeatable line-item arrays) from placeholder substitution
      if (Object.prototype.hasOwnProperty.call(this.context, ident) && typeof this.context[ident] !== 'function') {
        return this.context[ident];
      }
      throw new Error(`Unknown identifier "${ident}". Wrap field references in {braces}.`);
    }

    throw new Error(`Unexpected token "${t.value ?? t.type}" near position ${t.pos}`);
  }
}

export const safeEvaluateExpression = (
  logic: string,
  globalListData: Record<string, any[]> = {},
  crossRecordContext?: CrossRecordValidationContext,
  boundValues?: Record<string, any>
): any => {
  const normalized = normalizeLegacyCompiledExpression(logic);
  const tokens = tokenizeExpression(normalized);
  const context = {
    ...createSafeRuleContext(globalListData, crossRecordContext),
    ...(boundValues || {}),
  };
  const parser = new SafeExpressionParser(tokens, context);
  return parser.parse();
};

// ============================================================================
// CONDITION TREE COMPILER
// ============================================================================

const resolveFieldToken = (fieldId: string | undefined, fields: any[]): string => {
  if (!fieldId) return '""';
  const f = fields.find((item) => item.id === fieldId || item.name === fieldId);
  if (!f) return `{${fieldId}}`;
  return f.name ? `{${f.name}}` : `{{${f.id}}}`;
};

const formatLiteralForExpression = (val: any, field?: any): string => {
  if (val === undefined || val === null) return '""';
  const isNumericField =
    field && ['number', 'currency', 'calculation', 'rating', 'progress', 'slider'].includes(field.type);
  if (typeof val === 'number' || (isNumericField && val !== '' && !isNaN(Number(val)))) {
    return String(Number(val));
  }
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return `"${String(val).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
};

const resolveVariableToken = (varKey: string): string => {
  if (varKey === '{{today}}') return 'TODAY()';
  if (varKey === '{{now}}') return 'NOW()';
  return `"${String(varKey)}"`;
};

/**
 * Compiles a structured visual ValidationConditionNode tree into a readable, safe expression string
 * compatible with evaluateRuleExpression().
 */
export const compileConditionTreeToExpression = (
  node: ValidationConditionNode | undefined,
  fields: any[]
): string => {
  if (!node) return '';

  if (node.type === 'group') {
    const children = (node.rules || [])
      .map((child) => compileConditionTreeToExpression(child, fields))
      .filter(Boolean);
    if (children.length === 0) return '';
    if (children.length === 1) return children[0];
    const fn = node.logicalOperator === 'OR' ? 'OR' : 'AND';
    return `${fn}(${children.join(', ')})`;
  }

  if (!node.fieldId) return '';
  const field = fields.find((f) => f.id === node.fieldId || f.name === node.fieldId);
  const lhs = resolveFieldToken(node.fieldId, fields);
  const op = node.operator || 'equals';

  if (op === 'is_empty') return `IS_NULL(${lhs})`;
  if (op === 'not_empty') return `NOT(IS_NULL(${lhs}))`;
  if (op === 'is_true') return `${lhs} == true`;
  if (op === 'is_false') return `${lhs} == false`;
  if (op === 'is_unique') {
    const keyName = field?.name || field?.id || node.fieldId;
    return `IS_UNIQUE("${String(keyName).replace(/"/g, '\\"')}", ${lhs})`;
  }

  const rhs =
    node.valueType === 'field'
      ? resolveFieldToken(node.value, fields)
      : node.valueType === 'variable'
        ? resolveVariableToken(String(node.value || ''))
        : formatLiteralForExpression(node.value, field);

  switch (op) {
    case 'equals':
      return `${lhs} == ${rhs}`;
    case 'not_equals':
      return `${lhs} != ${rhs}`;
    case 'greater_than':
    case 'after':
      return `${lhs} > ${rhs}`;
    case 'greater_or_equal':
    case 'on_or_after':
      return `${lhs} >= ${rhs}`;
    case 'less_than':
    case 'before':
      return `${lhs} < ${rhs}`;
    case 'less_or_equal':
    case 'on_or_before':
      return `${lhs} <= ${rhs}`;
    case 'contains':
      return `CONTAINS_CI(${lhs}, ${rhs})`;
    case 'not_contains':
      return `NOT(CONTAINS_CI(${lhs}, ${rhs}))`;
    case 'starts_with':
      return `STARTS_WITH(${lhs}, ${rhs})`;
    case 'ends_with':
      return `ENDS_WITH(${lhs}, ${rhs})`;
    case 'matches_regex':
      return `REGEX_MATCH(${lhs}, ${rhs})`;
    case 'min_length':
      return `LEN(${lhs}) >= ${Number(node.value || 0)}`;
    case 'max_length':
      return `LEN(${lhs}) <= ${Number(node.value || 0)}`;
    case 'is_one_of': {
      const list = Array.isArray(node.value)
        ? node.value
        : String(node.value || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      const formatted = `[${list.map((v) => formatLiteralForExpression(v, field)).join(', ')}]`;
      return `IN_LIST(${lhs}, ${formatted})`;
    }
    case 'is_not_one_of': {
      const list = Array.isArray(node.value)
        ? node.value
        : String(node.value || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      const formatted = `[${list.map((v) => formatLiteralForExpression(v, field)).join(', ')}]`;
      return `NOT(IN_LIST(${lhs}, ${formatted}))`;
    }
    case 'in_global_list':
      return `IN_GLOBAL_LIST(${lhs}, ${formatLiteralForExpression(node.value)})`;
    case 'not_in_global_list':
      return `NOT_IN_GLOBAL_LIST(${lhs}, ${formatLiteralForExpression(node.value)})`;
    default:
      return `${lhs} == ${rhs}`;
  }
};

// ============================================================================
// SYNTAX VALIDATOR
// ============================================================================

export interface ExpressionDiagnostic {
  valid: boolean;
  warnings: string[];
  errors: string[];
}

export const validateExpressionSyntax = (expression: string, fields: any[]): ExpressionDiagnostic => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!expression || !expression.trim()) {
    return { valid: true, warnings, errors };
  }

  let parens = 0;
  let braces = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < expression.length; i++) {
    const ch = expression[i];
    const prev = i > 0 ? expression[i - 1] : '';
    if (ch === "'" && !inDouble && prev !== '\\') inSingle = !inSingle;
    else if (ch === '"' && !inSingle && prev !== '\\') inDouble = !inDouble;
    if (inSingle || inDouble) continue;
    if (ch === '(') parens++;
    else if (ch === ')') parens--;
    else if (ch === '{') braces++;
    else if (ch === '}') braces--;
    if (parens < 0) {
      errors.push('Unexpected closing parenthesis ")"');
      break;
    }
    if (braces < 0) {
      errors.push('Unexpected closing brace "}"');
      break;
    }
  }
  if (inSingle || inDouble) errors.push('Unclosed string literal');
  if (parens > 0) errors.push('Unclosed parenthesis "("');
  if (braces > 0) errors.push('Unclosed field brace "{"');

  const singleBraceRegex = /(?<!\{)\{([^{}]+)\}(?!\})/g;
  let match;
  while ((match = singleBraceRegex.exec(expression)) !== null) {
    const token = match[1];
    if (token.toLowerCase() === 'record key' || token === '_record_key') continue;
    const exists = fields.some((f) => f.name === token || f.label === token || f.id === token);
    if (!exists && fields.length > 0) {
      warnings.push(`Unknown field reference: {${token}}`);
    }
  }

  if (errors.length === 0) {
    try {
      const testLogic = expression.replace(/\{\{[^{}]+\}\}/g, '0').replace(/\{[^{}]+\}/g, '0');
      safeEvaluateExpression(testLogic, {});
    } catch (e: any) {
      errors.push(e?.message || 'Invalid formula syntax');
    }
  }

  return { valid: errors.length === 0, warnings, errors };
};

// ============================================================================
// FIELD VALUE RESOLUTION & EXPRESSION EVALUATION
// ============================================================================

const resolveFieldValue = (f: any, data: Record<string, any>): any => {
  let value = data[f.id];
  if ((value === undefined || value === null) && f.name) {
    value = data[f.name];
  }
  if ((value === undefined || value === null) && f.label) {
    value = data[f.label];
  }

  // Handle nested fields in container structures
  if (value === undefined || value === null) {
    for (const key in data) {
      if (data[key] && typeof data[key] === 'object' && !Array.isArray(data[key])) {
        if (data[key][f.id] !== undefined) {
          value = data[key][f.id];
          break;
        }
        if (f.name && data[key][f.name] !== undefined) {
          value = data[key][f.name];
          break;
        }
      }
    }
  }

  if (value === undefined || value === null || value === '') {
    const numericTypes = ['number', 'currency', 'calculation'];
    value = numericTypes.includes(f.type) ? 0 : '';
  }

  return value;
};

const substitutePlaceholders = (
  expression: string,
  data: Record<string, any>,
  fields: any[]
): { logic: string; resolvedFields: Record<string, any>; boundValues: Record<string, any> } => {
  let logic = expression;
  const resolvedFields: Record<string, any> = {};
  const boundValues: Record<string, any> = {};
  let boundIdx = 0;

  const formatBoundOrLiteral = (val: any): string => {
    if (typeof val === 'number') return val.toString();
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    if (val !== null && typeof val === 'object') {
      const token = `__arg_${boundIdx++}`;
      boundValues[token] = val;
      return token;
    }
    return `"${String(val ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  };

  const sortedFields = [...fields].sort((a, b) => {
    const lenA = Math.max(a.label?.length || 0, a.name?.length || 0);
    const lenB = Math.max(b.label?.length || 0, b.name?.length || 0);
    return lenB - lenA;
  });

  sortedFields.forEach((f) => {
    const value = resolveFieldValue(f, data);
    resolvedFields[f.name || f.id] = value;

    const safeReplacement = formatBoundOrLiteral(value);

    if (f.id) {
      const escapedId = String(f.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      logic = logic.replace(new RegExp(`\\{\\{${escapedId}\\}\\}`, 'g'), safeReplacement);
      logic = logic.replace(new RegExp(`\\{${escapedId}\\}`, 'g'), safeReplacement);
    }

    if (f.name) {
      const escapedSlug = String(f.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      logic = logic
        .replace(new RegExp(`\\{${escapedSlug}\\}`, 'gi'), safeReplacement)
        .replace(new RegExp(`\\{\\{${escapedSlug}\\}\\}`, 'g'), safeReplacement);
    }

    if (f.label) {
      const escapedLabel = String(f.label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      logic = logic
        .replace(new RegExp(`\\{${escapedLabel}\\}`, 'gi'), safeReplacement)
        .replace(new RegExp(`\\{\\{${escapedLabel}\\}\\}`, 'g'), safeReplacement);
    }
  });

  // Replace any remaining {key} tokens directly from data (for global/dynamic fields)
  logic = logic.replace(/\{\{([a-zA-Z0-9_]+)\}\}|\{([a-zA-Z0-9_ ]+)\}/g, (_m, k1, k2) => {
    const key = k1 || k2;
    if (key.toLowerCase() === 'record key' || key === '_record_key') {
      const rk = data._record_key || data.id || '';
      resolvedFields._record_key = rk;
      return `"${String(rk).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    }
    const raw = data[key];
    resolvedFields[key] = raw ?? '';
    return formatBoundOrLiteral(raw);
  });

  return { logic, resolvedFields, boundValues };
};

/**
 * Evaluates a validation rule expression safely against record data.
 * Evaluates to true when valid, and false when violating the constraint.
 */
export const evaluateRuleExpression = (
  expression: string,
  data: Record<string, any>,
  fields: any[],
  globalListData: Record<string, any[]> = {},
  crossRecordContext?: CrossRecordValidationContext
): boolean => {
  if (!expression || expression.trim() === '') return true;
  try {
    const { logic, boundValues } = substitutePlaceholders(expression, data, fields);
    return Boolean(safeEvaluateExpression(logic, globalListData, crossRecordContext, boundValues));
  } catch (error) {
    console.error('[ValidationEngine] Error evaluating expression:', expression, error);
    return true;
  }
};

// ============================================================================
// DECISION TABLE EVALUATOR (GoRules-style)
// ============================================================================

const matchesDecisionCell = (actual: any, cellExpr: string): boolean => {
  const trimmed = String(cellExpr ?? '').trim();
  if (!trimmed || trimmed === '*' || trimmed.toLowerCase() === 'any') return true;

  // Numeric inclusive range: e.g. "10..100"
  const rangeMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)$/);
  if (rangeMatch) {
    const num = Number(actual);
    if (isNaN(num)) return false;
    return num >= Number(rangeMatch[1]) && num <= Number(rangeMatch[2]);
  }

  // Comparison operators: >=, <=, !=, ==, >, <
  const cmpMatch = trimmed.match(/^(>=|<=|!=|==|>|<)\s*(.+)$/);
  if (cmpMatch) {
    const op = cmpMatch[1];
    const rhsRaw = cmpMatch[2].trim().replace(/^["']|["']$/g, '');
    const rhsNum = Number(rhsRaw);
    const lhsNum = Number(actual);
    const bothNumeric = rhsRaw !== '' && !isNaN(rhsNum) && actual !== '' && actual !== null && actual !== undefined && !isNaN(lhsNum);
    const l = bothNumeric ? lhsNum : String(actual ?? '').toLowerCase();
    const r = bothNumeric ? rhsNum : rhsRaw.toLowerCase();
    if (op === '>=') return l >= r;
    if (op === '<=') return l <= r;
    if (op === '>') return l > r;
    if (op === '<') return l < r;
    if (op === '!=') return l !== r;
    if (op === '==') return l === r;
  }

  // Comma-separated list (OR): "Gold, Platinum"
  if (trimmed.includes(',')) {
    const options = trimmed.split(',').map((s) => s.trim().replace(/^["']|["']$/g, '').toLowerCase());
    return options.includes(String(actual ?? '').trim().toLowerCase());
  }

  // Exact match
  const cleanTarget = trimmed.replace(/^["']|["']$/g, '');
  if (cleanTarget.toLowerCase() === 'true' || cleanTarget.toLowerCase() === 'false') {
    return Boolean(actual) === (cleanTarget.toLowerCase() === 'true');
  }
  return String(actual ?? '').trim().toLowerCase() === cleanTarget.toLowerCase();
};

export const evaluateDecisionTable = (
  table: DecisionTableConfig | undefined,
  data: Record<string, any>,
  fields: any[]
): RuleEvaluationTraceResult => {
  const resolvedFields: Record<string, any> = {};
  const steps: RuleEvaluationTraceStep[] = [];

  if (!table || !Array.isArray(table.rows) || table.rows.length === 0) {
    return { valid: true, resolvedFields, steps };
  }

  // Resolve all input column values
  const colValues: Record<string, any> = {};
  for (const col of table.inputs || []) {
    const field = fields.find((f) => f.id === col.fieldId || f.name === col.fieldId) || {
      id: col.fieldId,
      name: col.fieldId,
      label: col.label || col.fieldId,
      type: 'text',
    };
    const val = resolveFieldValue(field, data);
    colValues[col.id] = val;
    resolvedFields[field.name || field.id] = val;
  }

  let matchedFailure: DecisionTableRow | null = null;
  let matchedAny = false;

  for (let idx = 0; idx < table.rows.length; idx++) {
    const row = table.rows[idx];
    let rowMatches = true;
    const cellDetails: string[] = [];

    for (const col of table.inputs || []) {
      const expr = row.conditions?.[col.id] ?? '*';
      const val = colValues[col.id];
      const ok = matchesDecisionCell(val, expr);
      cellDetails.push(`${col.label || col.fieldId}=${JSON.stringify(val)} vs "${expr}" (${ok ? 'match' : 'no'})`);
      if (!ok) {
        rowMatches = false;
        break;
      }
    }

    steps.push({
      step: `Row ${idx + 1}${row.description ? `: ${row.description}` : ''}`,
      detail: rowMatches
        ? `Matched (${cellDetails.join(', ')}) → ${row.valid ? 'Valid' : 'Violation'}`
        : `Skipped (${cellDetails.join(', ')})`,
      passed: rowMatches ? row.valid : true,
    });

    if (rowMatches) {
      matchedAny = true;
      if (!row.valid && !matchedFailure) {
        matchedFailure = row;
      }
      if (table.hitPolicy === 'first') {
        return {
          valid: row.valid,
          resolvedFields,
          steps,
          matchedRowId: row.id,
          overrideMessage: row.message,
          overrideSeverity: row.severity,
          overrideEnforcement: row.enforcement,
          outputs: row.outputs ? { ...row.outputs } : undefined,
        };
      }
    }
  }

  if (matchedFailure) {
    return {
      valid: false,
      resolvedFields,
      steps,
      matchedRowId: matchedFailure.id,
      overrideMessage: matchedFailure.message,
      overrideSeverity: matchedFailure.severity,
      overrideEnforcement: matchedFailure.enforcement,
      outputs: matchedFailure.outputs ? { ...matchedFailure.outputs } : undefined,
    };
  }

  if (!matchedAny) {
    steps.push({
      step: 'Default Outcome',
      detail: `No rows matched → Default is ${table.defaultValid ? 'Valid' : 'Violation'}`,
      passed: table.defaultValid,
    });
    return {
      valid: table.defaultValid,
      resolvedFields,
      steps,
      overrideMessage: table.defaultMessage,
      outputs: table.defaultOutputs ? { ...table.defaultOutputs } : undefined,
    };
  }

  return { valid: true, resolvedFields, steps };
};

// ============================================================================
// SINGLE RULE TRACE EVALUATOR (for Sandbox & /evaluate API)
// ============================================================================

export const evaluateRuleWithTrace = (
  rule: ValidationRule,
  data: Record<string, any>,
  fields: any[],
  globalListData: Record<string, any[]> = {},
  crossRecordContext?: CrossRecordValidationContext
): RuleEvaluationTraceResult => {
  const attachOutcome = (res: RuleEvaluationTraceResult): RuleEvaluationTraceResult => {
    const baseOutputs = res.valid ? rule.passOutputs : rule.failOutputs;
    const mergedOutputs =
      baseOutputs || res.outputs ? { ...(baseOutputs || {}), ...(res.outputs || {}) } : undefined;
    const actions = res.valid ? rule.onPassActions : rule.onFailActions;
    return {
      ...res,
      outputs: mergedOutputs,
      triggeredActions: Array.isArray(actions) && actions.length > 0 ? actions : undefined,
    };
  };

  if (rule.mode === 'decision_table' && rule.decisionTable) {
    return attachOutcome(evaluateDecisionTable(rule.decisionTable, data, fields));
  }

  const effectiveExpression =
    rule.mode === 'visual' && rule.conditionTree
      ? compileConditionTreeToExpression(rule.conditionTree, fields) || rule.expression
      : rule.expression;

  if (!effectiveExpression || !effectiveExpression.trim()) {
    return attachOutcome({ valid: true, resolvedFields: {}, steps: [] });
  }

  try {
    const { logic, resolvedFields } = substitutePlaceholders(effectiveExpression, data, fields);
    const steps: RuleEvaluationTraceStep[] = [];

    // Trace individual visual conditions if available
    if (rule.mode === 'visual' && rule.conditionTree) {
      const traceNode = (node: ValidationConditionNode, depth = 0) => {
        if (node.type === 'group') {
          const groupExpr = compileConditionTreeToExpression(node, fields);
          const { logic: groupLogic } = substitutePlaceholders(groupExpr, data, fields);
          const groupPassed = Boolean(safeEvaluateExpression(groupLogic, globalListData, crossRecordContext));
          steps.push({
            step: `${'  '.repeat(depth)}Group (${node.logicalOperator || 'AND'})`,
            detail: `${groupExpr} → ${groupPassed ? 'Valid' : 'Failed'}`,
            passed: groupPassed,
          });
          (node.rules || []).forEach((child) => traceNode(child, depth + 1));
        } else if (node.fieldId) {
          const leafExpr = compileConditionTreeToExpression(node, fields);
          const { logic: leafLogic } = substitutePlaceholders(leafExpr, data, fields);
          const leafPassed = Boolean(safeEvaluateExpression(leafLogic, globalListData, crossRecordContext));
          steps.push({
            step: `${'  '.repeat(depth)}Condition`,
            detail: `${leafExpr}  [evaluated: ${leafLogic}]`,
            passed: leafPassed,
          });
        }
      };
      traceNode(rule.conditionTree);
    } else {
      const passed = Boolean(safeEvaluateExpression(logic, globalListData, crossRecordContext));
      steps.push({
        step: 'Formula',
        detail: `${effectiveExpression}  [evaluated: ${logic}]`,
        passed,
      });
      return attachOutcome({ valid: passed, resolvedFields, steps });
    }

    const valid = Boolean(safeEvaluateExpression(logic, globalListData, crossRecordContext));
    return attachOutcome({ valid, resolvedFields, steps });
  } catch (err: any) {
    return attachOutcome({
      valid: false,
      error: err?.message || 'Formula evaluation error',
      resolvedFields: {},
      steps: [{ step: 'Evaluation Error', detail: err?.message || 'Unknown error', passed: false }],
    });
  }
};

// ============================================================================
// RECORD VALIDATION ORCHESTRATOR
// ============================================================================

export interface ValidationError {
  message: string;
  severity: 'error' | 'warning' | 'info';
  enforcement: 'block' | 'confirm' | 'allow';
  showBanner: boolean;
  showInline: boolean;
  showToast: boolean;
  ruleId?: string;
  ruleName?: string;
  targetFieldIds?: string[];
  requireBypassReason?: boolean;
  outputs?: Record<string, any>;
  triggeredActions?: RuleOutcomeAction[];
  trace?: RuleEvaluationTraceStep[];
}

export interface ValidateRecordOptions {
  isNewRecord?: boolean;
  isDelete?: boolean;
  previousStatus?: string;
  userRole?: string;
  userRoles?: string[];
  now?: Date;
  includeTrace?: boolean;
  stopOnFirstError?: boolean;
  crossRecordContext?: CrossRecordValidationContext;
}

const isWithinEffectiveWindow = (rule: ValidationRule, now: Date): boolean => {
  if (rule.effectiveFrom) {
    const start = new Date(rule.effectiveFrom);
    if (!isNaN(start.getTime()) && now < start) return false;
  }
  if (rule.effectiveTo) {
    const end = new Date(rule.effectiveTo);
    if (!isNaN(end.getTime()) && now > end) return false;
  }
  return true;
};

/**
 * Validates a record against an array of validation rules.
 * Returns a list of failed rules ordered by priority.
 */
export type RuleRecordTrigger = 'create' | 'update' | 'status_change' | 'delete';

export const getEffectiveRuleTriggers = (
  rule: Pick<ValidationRule, 'triggers' | 'triggerOn' | 'ruleType'>
): RuleRecordTrigger[] => {
  if (rule.ruleType === 'FUNCTION') return [];
  if (Array.isArray(rule.triggers)) return rule.triggers;
  switch (rule.triggerOn) {
    case 'create':
      return ['create'];
    case 'update':
      return ['update'];
    case 'delete':
      return ['delete'];
    case 'status_change':
      return ['status_change'];
    case 'on_demand':
      return [];
    case 'always':
    default:
      return ['create', 'update'];
  }
};

export const isNonDataLayoutField = (f: any): boolean => {
  if (!f || typeof f !== 'object') return true;
  const t = String(f.type || '').toLowerCase();
  return [
    'heading',
    'header',
    'subheader',
    'divider',
    'spacer',
    'container',
    'section',
    'group',
    'field_group',
    'fieldgroup',
    'card',
    'panel',
    'tabs',
    'tab',
    'columns',
    'column',
    'grid',
    'row',
    'accordion',
    'callout',
    'banner',
    'alert',
    'info_box',
    'infobox',
    'button',
    'action',
    'html',
    'embed',
  ].includes(t);
};

export const validateRecordRules = (
  data: Record<string, any>,
  rules: ValidationRule[] | undefined,
  fields: any[],
  globalListData: Record<string, any[]> = {},
  bypassedRuleIds?: Set<string>,
  options?: ValidateRecordOptions
): ValidationError[] => {
  if (!rules || !Array.isArray(rules)) return [];

  const now = options?.now || new Date();
  const normalizedUserRoles = new Set<string>(
    [...(options?.userRoles || []), ...(options?.userRole ? [options.userRole] : [])]
      .filter(Boolean)
      .map((r) => String(r).toLowerCase())
  );

  const sortedRules = [...rules].sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
  const errors: ValidationError[] = [];

  for (const rule of sortedRules) {
    if (!rule) continue;
    if (bypassedRuleIds?.has(rule.id)) continue;
    if (!rule.isActive) continue;
    if (rule.status === 'DRAFT' || rule.status === 'PAUSED' || rule.status === 'ARCHIVED') continue;
    if (!isWithinEffectiveWindow(rule, now)) continue;

    // Respect role exemptions
    if (normalizedUserRoles.size > 0 && rule.exemptRoles && rule.exemptRoles.length > 0) {
      if (rule.exemptRoles.some((r) => normalizedUserRoles.has(String(r).toLowerCase()))) {
        continue;
      }
    }

    // Skip callable-only (UDF) or on-demand rules during automatic record save/delete validation
    const effectiveTriggers = getEffectiveRuleTriggers(rule);
    if (rule.ruleType === 'FUNCTION' || effectiveTriggers.length === 0) continue;

    // Respect multi-trigger scope
    if (options?.isDelete) {
      if (!effectiveTriggers.includes('delete')) continue;
    } else {
      const isCreate = options?.isNewRecord === true;
      const isUpdate = options?.isNewRecord === false;
      const matchesCreate = effectiveTriggers.includes('create') && (isCreate || options?.isNewRecord === undefined);
      const matchesUpdate = effectiveTriggers.includes('update') && (isUpdate || options?.isNewRecord === undefined);

      let matchesStatusChange = false;
      if (effectiveTriggers.includes('status_change')) {
        const nextStatus = String(data?.status ?? '').toLowerCase();
        const prevStatus = String(options?.previousStatus ?? '').toLowerCase();
        if (nextStatus && nextStatus !== prevStatus) {
          matchesStatusChange = !rule.targetStatus || nextStatus === rule.targetStatus.toLowerCase();
        }
      }

      if (!matchesCreate && !matchesUpdate && !matchesStatusChange) continue;
    }

    const traceResult = evaluateRuleWithTrace(rule, data, fields, globalListData, options?.crossRecordContext);

    if (!traceResult.valid) {
      const sev = traceResult.overrideSeverity || rule.severity || 'error';
      const enforcement: 'block' | 'confirm' | 'allow' =
        traceResult.overrideEnforcement ||
        rule.enforcement ||
        (sev === 'error'
          ? 'block'
          : sev === 'warning' && rule.bypassMode === 'confirm'
            ? 'confirm'
            : 'allow');

      errors.push({
        message: traceResult.overrideMessage || rule.errorMessage || `Validation rule '${rule.name}' failed.`,
        severity: sev,
        enforcement,
        showBanner: rule.showBanner !== false,
        showInline: rule.showInline !== false,
        showToast: rule.showToast !== false,
        ruleId: rule.id,
        ruleName: rule.name,
        targetFieldIds: rule.targetFieldIds,
        requireBypassReason: Boolean(rule.requireBypassReason),
        ...(traceResult.outputs ? { outputs: traceResult.outputs } : {}),
        ...(traceResult.triggeredActions ? { triggeredActions: traceResult.triggeredActions } : {}),
        ...(options?.includeTrace ? { trace: traceResult.steps } : {}),
      });

      if (enforcement === 'block' && (options?.stopOnFirstError || rule.stopOnFirstError)) {
        break;
      }
    }
  }

  return errors;
};

const rulesetsCache = new Map<string, { fetchedAt: number; rulesets: any[] }>();

export const invalidateValidationRulesetsCache = (tenantId?: string) => {
  if (tenantId) rulesetsCache.delete(tenantId);
  else rulesetsCache.clear();
};

/**
 * Fetches Global and Module-bound validation rulesets from /api/validations (with 60s in-memory cache).
 */
export const fetchExternalValidationRulesets = async (
  apiBaseUrl: string,
  tenantId?: string,
  token?: string
): Promise<any[]> => {
  if (!tenantId) return [];
  const cached = rulesetsCache.get(tenantId);
  if (cached && Date.now() - cached.fetchedAt < 60_000) {
    return cached.rulesets;
  }
  try {
    const res = await fetch(`${apiBaseUrl}/api/validations`, {
      headers: {
        'x-tenant-id': tenantId,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) return cached?.rulesets || [];
    const data = await res.json();
    const rulesets = Array.isArray(data) ? data : [];
    rulesetsCache.set(tenantId, { fetchedAt: Date.now(), rulesets });
    return rulesets;
  } catch {
    return cached?.rulesets || [];
  }
};

/**
 * Merges module-embedded validationRules with matching Global & Module-bound rulesets.
 */
export const mergeValidationRulesForModule = (
  moduleId: string | undefined,
  moduleRules: ValidationRule[] = [],
  externalRulesets: any[] = []
): ValidationRule[] => {
  const merged = [...(moduleRules || [])];
  const seenIds = new Set(merged.map((r) => r.id));

  externalRulesets.forEach((rs) => {
    if (rs?.status === 'DRAFT' || rs?.status === 'PAUSED' || rs?.status === 'ARCHIVED') return;
    const appliesGlobally = rs?.scope === 'GLOBAL' || !rs?.moduleId;
    const appliesToModule = moduleId && rs?.moduleId === moduleId;
    if ((appliesGlobally || appliesToModule) && Array.isArray(rs?.rules)) {
      rs.rules.forEach((r: ValidationRule) => {
        if (r && r.id && !seenIds.has(r.id)) {
          seenIds.add(r.id);
          merged.push({
            ...r,
            priority: r.priority ?? rs.priority ?? 100,
            stopOnFirstError: r.stopOnFirstError ?? rs.stopOnFirstError ?? false,
            effectiveFrom: r.effectiveFrom ?? rs.effectiveFrom ?? null,
            effectiveTo: r.effectiveTo ?? rs.effectiveTo ?? null,
            status: r.status ?? rs.status ?? 'ACTIVE',
          });
        }
      });
    }
  });

  return merged;
};

/**
 * Resolves a dot-notation path (e.g. "customer.address.city") from an API response object.
 */
export const resolveDotPathValue = (obj: any, path: string): any => {
  if (!obj || typeof obj !== 'object' || !path) return undefined;
  if (obj[path] !== undefined) return obj[path];
  return path.split('.').reduce((acc, part) => (acc && typeof acc === 'object' ? acc[part] : undefined), obj);
};

/**
 * Evaluates a VisualRuleBuilder condition tree against record data.
 */
export const evaluateVisualCondition = (
  condition: ValidationConditionNode | undefined,
  data: Record<string, any>,
  fields: any[],
  globalListData: Record<string, any[]> = {}
): boolean => {
  if (!condition) return true;
  const expr = compileConditionTreeToExpression(condition, fields);
  if (!expr) return true;
  return evaluateRuleExpression(expr, data, fields, globalListData);
};
