import { VisualQueryConfig } from '../types/queryBuilder';

/**
 * Deterministic client-side compiler matching server/services/queryExecutionService.ts
 * Supports single-source and multi-source JOIN visual queries.
 */
export function compileVisualQueryToSql(config: VisualQueryConfig): string {
  const formatSource = (sourceType: 'module' | 'table', rawName: string) => {
    const trimmed = (rawName || 'records').trim();
    return sourceType === 'module' || trimmed.includes(' ')
      ? `"${trimmed.replace(/"/g, '')}"`
      : trimmed.replace(/[^a-zA-Z0-9_]/g, '');
  };

  const quoteIdent = (col: string) => {
    const clean = col.replace(/[^a-zA-Z0-9_]/g, '');
    return clean ? `"${clean}"` : '*';
  };

  const safeSource = formatSource(config.sourceType, config.sourceName);
  const activeJoins = (config.joins || []).filter((j) => j.sourceName && j.leftField && j.rightField);
  const hasJoins = activeJoins.length > 0;

  // Resolve a field reference (either plain "col" on primary or "t1.col" on a joined source)
  const colRef = (col: string) => {
    if (col === '*') return '*';
    if (col.includes('.')) {
      const [alias, field] = col.split('.');
      return `${alias.replace(/[^a-zA-Z0-9_]/g, '')}.${quoteIdent(field)}`;
    }
    return hasJoins ? `t0.${quoteIdent(col)}` : quoteIdent(col);
  };

  const selectParts: string[] = [];
  const hasAggs = Array.isArray(config.aggregations) && config.aggregations.length > 0;
  const groupCols = Array.isArray(config.groupBy) ? config.groupBy.filter(Boolean) : [];

  if (hasAggs) {
    groupCols.forEach((g) => selectParts.push(colRef(g)));
    config.aggregations.forEach((agg) => {
      const fn = ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX'].includes(agg.func) ? agg.func : 'COUNT';
      const target = agg.field === '*' ? '*' : colRef(agg.field);
      const expr =
        fn === 'SUM' || fn === 'AVG'
          ? `${fn}(NULLIF(${target}::text, '')::numeric)`
          : `${fn}(${target})`;
      const baseField = agg.field === '*' ? 'all' : agg.field.replace(/\./g, '_');
      const alias = (agg.alias || `${fn.toLowerCase()}_${baseField}`).replace(/[^a-zA-Z0-9_]/g, '_');
      selectParts.push(`${expr} AS ${alias}`);
    });
  } else {
    const primaryFields = Array.isArray(config.selectedFields) ? config.selectedFields : [];
    if (primaryFields.length > 0) {
      primaryFields.forEach((f) => selectParts.push(colRef(f)));
    } else {
      selectParts.push(hasJoins ? 't0.*' : '*');
    }

    // Append selected fields from joined sources with collision-safe aliases
    if (hasJoins) {
      activeJoins.forEach((j, idx) => {
        const alias = `t${idx + 1}`;
        const prefix = j.sourceName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, '') || alias;
        (j.selectedFields || []).forEach((jf) => {
          const safeCol = jf.replace(/[^a-zA-Z0-9_]/g, '');
          if (safeCol) {
            selectParts.push(`${alias}."${safeCol}" AS "${prefix}_${safeCol}"`);
          }
        });
      });
    }
  }

  const lines: string[] = [];
  lines.push(`SELECT\n  ${selectParts.join(',\n  ')}`);
  lines.push(hasJoins ? `FROM ${safeSource} t0` : `FROM ${safeSource}`);

  activeJoins.forEach((j, idx) => {
    const alias = `t${idx + 1}`;
    const joinKw = ['LEFT JOIN', 'INNER JOIN', 'RIGHT JOIN'].includes(j.joinType) ? j.joinType : 'LEFT JOIN';
    const joinTarget = formatSource(j.sourceType, j.sourceName);
    lines.push(`${joinKw} ${joinTarget} ${alias} ON t0.${quoteIdent(j.leftField)} = ${alias}.${quoteIdent(j.rightField)}`);
  });

  const validFilters = (config.filters || []).filter((f) => f.field);
  if (validFilters.length > 0) {
    const conj = config.filterConjunction === 'OR' ? ' OR ' : '\n  AND ';
    const clauses = validFilters.map((f) => {
      const col = colRef(f.field);
      if (f.operator === 'IS NULL' || f.operator === 'IS NOT NULL') {
        return `${col} ${f.operator}`;
      }
      if (f.useParameter && f.parameterName) {
        const pName = f.parameterName.replace(/[^a-zA-Z0-9_]/g, '_');
        if (f.operator === 'ILIKE') {
          return `(:${pName} IS NULL OR ${col}::text ILIKE '%' || :${pName} || '%')`;
        }
        return `(:${pName} IS NULL OR ${col} ${f.operator} :${pName})`;
      }
      const val = String(f.value ?? '').replace(/'/g, "''");
      if (f.operator === 'ILIKE') {
        return `${col}::text ILIKE '%${val}%'`;
      }
      if (f.operator === 'IN') {
        const parts = val
          .split(',')
          .map((s) => `'${s.trim()}'`)
          .filter((s) => s !== "''");
        return parts.length > 0 ? `${col} IN (${parts.join(', ')})` : '1=1';
      }
      return `${col} ${f.operator} '${val}'`;
    });
    lines.push(`WHERE ${clauses.join(conj)}`);
  }

  if (hasAggs && groupCols.length > 0) {
    lines.push(`GROUP BY ${groupCols.map(colRef).join(', ')}`);
  }

  if (config.orderByField) {
    const dir = config.orderByDirection === 'ASC' ? 'ASC' : 'DESC';
    lines.push(`ORDER BY ${colRef(config.orderByField)} ${dir}`);
  }

  const limit = Math.min(Math.max(Number(config.limit) || 100, 1), 1000);
  lines.push(`LIMIT ${limit};`);

  return lines.join('\n');
}
