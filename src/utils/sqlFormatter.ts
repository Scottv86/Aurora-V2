/**
 * Lightweight, deterministic PostgreSQL SQL formatter that preserves
 * single-quoted string literals, double-quoted identifiers, comments,
 * and :parameter tokens.
 */
export function formatSql(input: string): string {
  if (!input || !input.trim()) return '';

  // Protect string literals and comments with placeholders
  const protectedTokens: string[] = [];
  const mask = (str: string) =>
    str.replace(/(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"[^"]*")/g, (match) => {
      const idx = protectedTokens.push(match) - 1;
      return `__SQL_TOKEN_${idx}__`;
    });

  const unmask = (str: string) =>
    str.replace(/__SQL_TOKEN_(\d+)__/g, (_, i) => protectedTokens[Number(i)] ?? '');

  let sql = mask(input.trim());

  // Normalize whitespace
  sql = sql.replace(/\s+/g, ' ');

  // Uppercase common SQL keywords
  const upperKeywords = [
    'SELECT', 'DISTINCT', 'FROM', 'WHERE', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN',
    'FULL JOIN', 'CROSS JOIN', 'JOIN', 'ON', 'GROUP BY', 'HAVING', 'ORDER BY',
    'LIMIT', 'OFFSET', 'UNION ALL', 'UNION', 'WITH', 'RECURSIVE', 'AS', 'AND', 'OR',
    'NOT', 'IN', 'IS NULL', 'IS NOT NULL', 'LIKE', 'ILIKE', 'BETWEEN', 'CASE',
    'WHEN', 'THEN', 'ELSE', 'END', 'ASC', 'DESC', 'NULLS FIRST', 'NULLS LAST',
  ];

  for (const kw of upperKeywords) {
    const regex = new RegExp(`\\b${kw.replace(/\s+/g, '\\s+')}\\b`, 'gi');
    sql = sql.replace(regex, kw);
  }

  // Insert newlines before major clauses
  const majorClauses = [
    'FROM', 'WHERE', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'FULL JOIN',
    'CROSS JOIN', 'JOIN', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT', 'OFFSET',
    'UNION ALL', 'UNION',
  ];

  for (const clause of majorClauses) {
    const regex = new RegExp(`\\s+(${clause})\\b`, 'g');
    sql = sql.replace(regex, `\n$1`);
  }

  // Indent AND / OR inside WHERE
  sql = sql.replace(/\s+(AND|OR)\b/g, '\n  $1');

  // Format SELECT column list cleanly on separate indented lines
  sql = sql.replace(/\bSELECT\s+(DISTINCT\s+)?([\s\S]*?)(?=\nFROM\b|$)/g, (_, distinct, cols) => {
    const header = distinct ? 'SELECT DISTINCT' : 'SELECT';
    // Split commas only at parenthesis depth 0
    const parts: string[] = [];
    let depth = 0;
    let current = '';
    for (let i = 0; i < cols.length; i++) {
      const ch = cols[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        parts.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) parts.push(current.trim());
    if (parts.length <= 1) return `${header} ${parts[0] || ''}`;
    return `${header}\n  ${parts.join(',\n  ')}`;
  });

  return unmask(sql).trim();
}
