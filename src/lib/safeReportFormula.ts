/**
 * Safe, zero-eval, zero-Function recursive-descent formula evaluator for Aurora Reports.
 * Supports spreadsheet/Aurora expressions (IF, TIMESPAN, DATEDIFF, CONCAT, ROUND, SUM, etc.),
 * arithmetic, comparisons, boolean logic, ternary operators, and {field} references.
 */

type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'BOOLEAN'
  | 'NULL'
  | 'IDENT'
  | 'FIELD'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'QUESTION'
  | 'COLON'
  | 'EOF';

interface Token {
  type: TokenType;
  value: any;
  pos: number;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];

    // Whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Field reference {field} or {{field}}
    if (ch === '{') {
      const start = i;
      const isDouble = input[i + 1] === '{';
      i += isDouble ? 2 : 1;
      let name = '';
      while (i < len && input[i] !== '}') {
        name += input[i++];
      }
      if (i >= len || input[i] !== '}') {
        throw new Error(`Unclosed field reference at position ${start}`);
      }
      i++;
      if (isDouble && input[i] === '}') i++;
      tokens.push({ type: 'FIELD', value: name.trim(), pos: start });
      continue;
    }

    // String literal
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i++;
      let str = '';
      while (i < len && input[i] !== quote) {
        if (input[i] === '\\' && i + 1 < len) {
          i++;
          const esc = input[i++];
          if (esc === 'n') str += '\n';
          else if (esc === 't') str += '\t';
          else str += esc;
        } else {
          str += input[i++];
        }
      }
      if (i >= len) {
        throw new Error(`Unclosed string literal at position ${start}`);
      }
      i++; // closing quote
      tokens.push({ type: 'STRING', value: str, pos: start });
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] || ''))) {
      const start = i;
      let numStr = '';
      while (i < len && /[0-9.]/.test(input[i])) {
        numStr += input[i++];
      }
      const num = Number(numStr);
      if (Number.isNaN(num)) {
        throw new Error(`Invalid number "${numStr}" at position ${start}`);
      }
      tokens.push({ type: 'NUMBER', value: num, pos: start });
      continue;
    }

    // Multi-char operators
    const three = input.slice(i, i + 3);
    if (three === '===' || three === '!==') {
      tokens.push({ type: 'OP', value: three, pos: i });
      i += 3;
      continue;
    }
    const two = input.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) {
      tokens.push({ type: 'OP', value: two, pos: i });
      i += 2;
      continue;
    }

    // Single-char operators & punctuation
    if ('+-*/%<>!='.includes(ch)) {
      tokens.push({ type: 'OP', value: ch, pos: i });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(', pos: i++ });
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')', pos: i++ });
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',', pos: i++ });
      continue;
    }
    if (ch === '?') {
      tokens.push({ type: 'QUESTION', value: '?', pos: i++ });
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'COLON', value: ':', pos: i++ });
      continue;
    }

    // Identifier / keyword
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      let ident = '';
      while (i < len && /[a-zA-Z0-9_.]/.test(input[i])) {
        ident += input[i++];
      }
      const lower = ident.toLowerCase();
      if (lower === 'true') {
        tokens.push({ type: 'BOOLEAN', value: true, pos: start });
      } else if (lower === 'false') {
        tokens.push({ type: 'BOOLEAN', value: false, pos: start });
      } else if (lower === 'null') {
        tokens.push({ type: 'NULL', value: null, pos: start });
      } else {
        tokens.push({ type: 'IDENT', value: ident, pos: start });
      }
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i}`);
  }

  tokens.push({ type: 'EOF', value: null, pos: len });
  return tokens;
}

function parseDateValue(d: any): number | null {
  if (!d) return null;
  const ts = d instanceof Date ? d.getTime() : Date.parse(String(d));
  return Number.isNaN(ts) ? null : ts;
}

function computeTimespan(unit: string, d1: any, d2: any): number {
  const t1 = parseDateValue(d1);
  const t2 = parseDateValue(d2);
  if (t1 === null || t2 === null) return 0;
  const diffMs = t2 - t1;
  const u = String(unit || 'days').toLowerCase();
  if (u === 'ms' || u === 'milliseconds') return Math.round(diffMs);
  if (u === 's' || u === 'sec' || u === 'seconds') return Math.round(diffMs / 1000);
  if (u === 'mi' || u === 'min' || u === 'minutes') return Math.round(diffMs / (1000 * 60));
  if (u === 'h' || u === 'hr' || u === 'hours') return Math.round(diffMs / (1000 * 60 * 60));
  if (u === 'w' || u === 'weeks') return Math.round(diffMs / (1000 * 60 * 60 * 24 * 7));
  if (u === 'm' || u === 'months') return Math.round(diffMs / (1000 * 60 * 60 * 24 * 30.4375));
  if (u === 'y' || u === 'years') return Math.round(diffMs / (1000 * 60 * 60 * 24 * 365.25));
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

const BUILTIN_FUNCTIONS: Record<string, (...args: any[]) => any> = {
  // Logic
  IF: (c, t, e) => (c ? t : e),
  AND: (...args) => args.every(Boolean),
  OR: (...args) => args.some(Boolean),
  NOT: (c) => !c,
  SWITCH: (val, ...args) => {
    for (let i = 0; i < args.length - 1; i += 2) {
      if (val === args[i]) return args[i + 1];
    }
    return args.length % 2 === 1 ? args[args.length - 1] : null;
  },
  COALESCE: (...args) => args.find((a) => a !== null && a !== undefined && a !== '') ?? null,
  IS_NULL: (v) => v === null || v === undefined || v === '',
  IS_EMPTY: (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0),

  // Math
  ABS: (n) => Math.abs(Number(n) || 0),
  CEIL: (n) => Math.ceil(Number(n) || 0),
  FLOOR: (n) => Math.floor(Number(n) || 0),
  ROUND: (n, d = 0) => {
    const num = Number(n);
    if (Number.isNaN(num)) return 0;
    const dec = Math.max(0, Math.min(10, Number(d) || 0));
    return Number(num.toFixed(dec));
  },
  POW: (base, exp) => Math.pow(Number(base) || 0, Number(exp) || 0),
  PERCENT: (v, t) => (Number(t) === 0 ? 0 : (Number(v) / Number(t)) * 100),
  MAX: (...args) => {
    const nums = args.flat().map(Number).filter((n) => !Number.isNaN(n));
    return nums.length ? Math.max(...nums) : 0;
  },
  MIN: (...args) => {
    const nums = args.flat().map(Number).filter((n) => !Number.isNaN(n));
    return nums.length ? Math.min(...nums) : 0;
  },
  SUM: (...args) => args.flat().reduce((acc, v) => acc + (Number.isNaN(Number(v)) ? 0 : Number(v)), 0),
  AVG: (...args) => {
    const nums = args.flat().map(Number).filter((n) => !Number.isNaN(n));
    return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
  },

  // String
  LEN: (s) => String(s ?? '').length,
  CONCAT: (...args) => args.map((a) => (a === null || a === undefined ? '' : String(a))).join(''),
  UPPER: (s) => String(s ?? '').toUpperCase(),
  LOWER: (s) => String(s ?? '').toLowerCase(),
  PROPER: (s) =>
    String(s ?? '').replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase()),
  TRIM: (s) => String(s ?? '').trim(),
  SUBSTR: (s, start, len) => String(s ?? '').substring(Number(start) || 0, (Number(start) || 0) + (Number(len) || 0)),
  LEFT: (s, n) => String(s ?? '').substring(0, Math.max(0, Number(n) || 0)),
  RIGHT: (s, n) => {
    const str = String(s ?? '');
    const count = Math.max(0, Number(n) || 0);
    return str.substring(Math.max(0, str.length - count));
  },
  MID: (s, start, n) => {
    const str = String(s ?? '');
    const st = Math.max(0, (Number(start) || 1) - 1);
    return str.substring(st, st + Math.max(0, Number(n) || 0));
  },
  REPLACE: (s, f, r) => String(s ?? '').split(String(f ?? '')).join(String(r ?? '')),
  CONTAINS: (s, q) => String(s ?? '').includes(String(q ?? '')),
  SEARCH: (s, q) => String(s ?? '').toLowerCase().includes(String(q ?? '').toLowerCase()),
  FIND: (needle, haystack, start = 1) => {
    const pos = String(haystack ?? '').indexOf(String(needle ?? ''), Math.max(0, (Number(start) || 1) - 1));
    return pos === -1 ? 0 : pos + 1;
  },

  // Date & Time
  TODAY: () => new Date().toISOString().split('T')[0],
  NOW: () => new Date().toISOString(),
  YEAR: (d) => {
    const ts = parseDateValue(d);
    return ts === null ? null : new Date(ts).getUTCFullYear();
  },
  MONTH: (d) => {
    const ts = parseDateValue(d);
    return ts === null ? null : new Date(ts).getUTCMonth() + 1;
  },
  DAY: (d) => {
    const ts = parseDateValue(d);
    return ts === null ? null : new Date(ts).getUTCDate();
  },
  TIMESPAN: (unit, d1, d2) => computeTimespan(unit, d1, d2),
  DATEDIFF: (unit, d1, d2) => computeTimespan(unit, d1, d2),
};

function resolveRowField(row: Record<string, any>, fieldName: string): any {
  if (!row || !fieldName) return null;
  if (Object.prototype.hasOwnProperty.call(row, fieldName)) {
    return row[fieldName];
  }
  if (row.data && typeof row.data === 'object' && Object.prototype.hasOwnProperty.call(row.data, fieldName)) {
    return row.data[fieldName];
  }
  return null;
}

class FormulaParser {
  private tokens: Token[];
  private idx = 0;
  private row: Record<string, any>;

  constructor(tokens: Token[], row: Record<string, any>) {
    this.tokens = tokens;
    this.row = row;
  }

  private peek(): Token {
    return this.tokens[this.idx] || { type: 'EOF', value: null, pos: 0 };
  }

  private consume(): Token {
    return this.tokens[this.idx++];
  }

  public parse(): any {
    const val = this.parseTernary();
    if (this.peek().type !== 'EOF') {
      throw new Error(`Unexpected token "${this.peek().value}" at position ${this.peek().pos}`);
    }
    return val;
  }

  private parseTernary(): any {
    const cond = this.parseOr();
    if (this.peek().type === 'QUESTION') {
      this.consume();
      const thenVal = this.parseTernary();
      if (this.peek().type !== 'COLON') {
        throw new Error(`Expected ":" in ternary expression at position ${this.peek().pos}`);
      }
      this.consume();
      const elseVal = this.parseTernary();
      return cond ? thenVal : elseVal;
    }
    return cond;
  }

  private parseOr(): any {
    let left = this.parseAnd();
    while (this.peek().type === 'OP' && this.peek().value === '||') {
      this.consume();
      const right = this.parseAnd();
      left = Boolean(left || right);
    }
    return left;
  }

  private parseAnd(): any {
    let left = this.parseEquality();
    while (this.peek().type === 'OP' && this.peek().value === '&&') {
      this.consume();
      const right = this.parseEquality();
      left = Boolean(left && right);
    }
    return left;
  }

  private parseEquality(): any {
    let left = this.parseComparison();
    while (
      this.peek().type === 'OP' &&
      ['==', '===', '!=', '!==', '='].includes(this.peek().value)
    ) {
      const op = this.consume().value;
      const right = this.parseComparison();
      if (op === '===' || op === '==' || op === '=') {
        // eslint-disable-next-line eqeqeq
        left = op === '===' ? left === right : left == right;
      } else {
        // eslint-disable-next-line eqeqeq
        left = op === '!==' ? left !== right : left != right;
      }
    }
    return left;
  }

  private parseComparison(): any {
    let left = this.parseAdditive();
    while (this.peek().type === 'OP' && ['<', '<=', '>', '>='].includes(this.peek().value)) {
      const op = this.consume().value;
      const right = this.parseAdditive();
      const lNum = Number(left);
      const rNum = Number(right);
      const useNum = !Number.isNaN(lNum) && !Number.isNaN(rNum) && left !== '' && right !== '';
      const a = useNum ? lNum : String(left ?? '');
      const b = useNum ? rNum : String(right ?? '');
      if (op === '<') left = a < b;
      else if (op === '<=') left = a <= b;
      else if (op === '>') left = a > b;
      else left = a >= b;
    }
    return left;
  }

  private parseAdditive(): any {
    let left = this.parseMultiplicative();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMultiplicative();
      if (op === '+') {
        if (typeof left === 'string' || typeof right === 'string') {
          left = String(left ?? '') + String(right ?? '');
        } else {
          left = (Number(left) || 0) + (Number(right) || 0);
        }
      } else {
        left = (Number(left) || 0) - (Number(right) || 0);
      }
    }
    return left;
  }

  private parseMultiplicative(): any {
    let left = this.parseUnary();
    while (this.peek().type === 'OP' && ['*', '/', '%'].includes(this.peek().value)) {
      const op = this.consume().value;
      const right = this.parseUnary();
      const a = Number(left) || 0;
      const b = Number(right) || 0;
      if (op === '*') left = a * b;
      else if (op === '/') left = b === 0 ? 0 : a / b;
      else left = b === 0 ? 0 : a % b;
    }
    return left;
  }

  private parseUnary(): any {
    if (this.peek().type === 'OP' && (this.peek().value === '-' || this.peek().value === '!' || this.peek().value === '+')) {
      const op = this.consume().value;
      const val = this.parseUnary();
      if (op === '-') return -(Number(val) || 0);
      if (op === '+') return Number(val) || 0;
      return !val;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): any {
    const tok = this.peek();

    if (tok.type === 'NUMBER' || tok.type === 'STRING' || tok.type === 'BOOLEAN' || tok.type === 'NULL') {
      this.consume();
      return tok.value;
    }

    if (tok.type === 'FIELD') {
      this.consume();
      return resolveRowField(this.row, tok.value);
    }

    if (tok.type === 'LPAREN') {
      this.consume();
      const val = this.parseTernary();
      if (this.peek().type !== 'RPAREN') {
        throw new Error(`Expected ")" at position ${this.peek().pos}`);
      }
      this.consume();
      return val;
    }

    if (tok.type === 'IDENT') {
      this.consume();
      const name = String(tok.value);
      // Function call
      if (this.peek().type === 'LPAREN') {
        this.consume();
        const args: any[] = [];
        if (this.peek().type !== 'RPAREN') {
          args.push(this.parseTernary());
          while (this.peek().type === 'COMMA') {
            this.consume();
            args.push(this.parseTernary());
          }
        }
        if (this.peek().type !== 'RPAREN') {
          throw new Error(`Expected ")" after arguments to ${name}() at position ${this.peek().pos}`);
        }
        this.consume();
        const fn = BUILTIN_FUNCTIONS[name.toUpperCase()];
        if (!fn) {
          throw new Error(`Unsupported function "${name}()"`);
        }
        return fn(...args);
      }
      // Bare field reference fallback
      return resolveRowField(this.row, name);
    }

    throw new Error(`Unexpected token "${tok.value ?? tok.type}" at position ${tok.pos}`);
  }
}

/**
 * Validates syntax of a report calculated-field formula without executing arbitrary code.
 */
export function validateReportFormula(formula: string): { valid: boolean; error?: string } {
  if (!formula || !formula.trim()) {
    return { valid: false, error: 'Formula cannot be empty.' };
  }
  try {
    const tokens = tokenize(formula.trim());
    const parser = new FormulaParser(tokens, {});
    parser.parse();
    return { valid: true };
  } catch (err: any) {
    return { valid: false, error: err?.message || 'Invalid formula syntax.' };
  }
}

/**
 * Safely evaluates a report calculated-field formula against a single row.
 * Never uses eval() or new Function().
 */
export function evaluateReportFormula(formula: string, row: Record<string, any>): any {
  if (!formula || !formula.trim()) return null;
  try {
    const tokens = tokenize(formula.trim());
    const parser = new FormulaParser(tokens, row);
    const result = parser.parse();
    return result === undefined ? null : result;
  } catch {
    return null;
  }
}
