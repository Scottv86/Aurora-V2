import React, { useRef } from 'react';
import { Plus, Trash2, ArrowUp, ArrowDown, Table2, CheckCircle2, XCircle, HelpCircle, Upload, Download } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';
import { DecisionTableConfig, DecisionTableInputCol, DecisionTableRow, isNonDataLayoutField } from '../../lib/validationEngine';
import { SearchableFieldSelect } from './SearchableFieldSelect';

interface DecisionTableEditorProps {
  table: DecisionTableConfig;
  onChange: (next: DecisionTableConfig) => void;
  fields: any[];
  primaryGroupLabel?: string;
}

export const createDefaultDecisionTable = (fields: any[] = []): DecisionTableConfig => {
  const dataFields = fields.filter((f) => !isNonDataLayoutField(f));
  const f1 = dataFields[0] || { id: 'status', name: 'status', label: 'Status' };
  const f2 = dataFields[1] || { id: 'amount', name: 'amount', label: 'Amount' };

  const col1Id = `col_${Date.now()}_1`;
  const col2Id = `col_${Date.now()}_2`;

  return {
    hitPolicy: 'first',
    inputs: [
      { id: col1Id, fieldId: f1.id || f1.name, label: f1.label || f1.name || 'Field 1' },
      { id: col2Id, fieldId: f2.id || f2.name, label: f2.label || f2.name || 'Field 2' },
    ],
    rows: [
      {
        id: `row_${Date.now()}_1`,
        description: 'High-value approval required',
        conditions: { [col1Id]: '*', [col2Id]: '> 10000' },
        valid: false,
        severity: 'error',
        enforcement: 'block',
        message: 'Records over 10,000 require manager approval before saving.',
      },
      {
        id: `row_${Date.now()}_2`,
        description: 'Standard records allowed',
        conditions: { [col1Id]: '*', [col2Id]: '*' },
        valid: true,
        severity: 'info',
        enforcement: 'allow',
        message: '',
      },
    ],
    defaultValid: true,
    defaultMessage: 'Record did not match any approved rule row.',
  };
};

export const DecisionTableEditor: React.FC<DecisionTableEditorProps> = ({
  table,
  onChange,
  fields,
  primaryGroupLabel = 'Module Fields',
}) => {
  const dataFields = React.useMemo(
    () => fields.filter((f) => !isNonDataLayoutField(f)),
    [fields]
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const escapeCsvCell = (val: string) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const parseCsvLine = (line: string): string[] => {
    const cells: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const handleExportCsv = () => {
    const headers = [...table.inputs.map((c) => c.label || c.fieldId), 'Outcome', 'Message'];
    const lines = [headers.map(escapeCsvCell).join(',')];
    for (const row of table.rows) {
      const vals = [
        ...table.inputs.map((c) => row.conditions?.[c.id] ?? '*'),
        row.valid ? 'Valid' : 'Fail',
        row.message || '',
      ];
      lines.push(vals.map(escapeCsvCell).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'decision-table.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Decision table exported to CSV');
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '').trim();
        const rawLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (rawLines.length < 2) {
          toast.error('CSV must include a header row and at least one rule row.');
          return;
        }
        const headers = parseCsvLine(rawLines[0]);
        const outcomeIdx = headers.findIndex((h) => ['outcome', 'valid', 'result'].includes(h.toLowerCase()));
        const msgIdx = headers.findIndex((h) => ['message', 'error', 'reason'].includes(h.toLowerCase()));

        const inputHeaderIndices = headers
          .map((h, i) => ({ h, i }))
          .filter(({ i }) => i !== outcomeIdx && i !== msgIdx);

        if (inputHeaderIndices.length === 0) {
          toast.error('No input columns detected in CSV.');
          return;
        }

        const newInputs: DecisionTableInputCol[] = inputHeaderIndices.map(({ h, i }) => {
          const matchedField = dataFields.find(
            (f) =>
              (f.label && f.label.toLowerCase() === h.toLowerCase()) ||
              (f.name && f.name.toLowerCase() === h.toLowerCase()) ||
              (f.id && f.id.toLowerCase() === h.toLowerCase())
          );
          return {
            id: `col_${Date.now()}_${i}`,
            fieldId: matchedField?.id || matchedField?.name || h,
            label: matchedField?.label || h,
          };
        });

        const newRows: DecisionTableRow[] = rawLines.slice(1).map((line, rIdx) => {
          const cells = parseCsvLine(line);
          const conds: Record<string, string> = {};
          inputHeaderIndices.forEach(({ i }, colPos) => {
            conds[newInputs[colPos].id] = cells[i] || '*';
          });
          const rawOutcome = outcomeIdx >= 0 ? (cells[outcomeIdx] || '').toLowerCase() : 'fail';
          const isValid = ['valid', 'true', 'pass', 'allow', 'yes'].includes(rawOutcome);
          return {
            id: `row_${Date.now()}_${rIdx}`,
            conditions: conds,
            valid: isValid,
            severity: isValid ? 'info' : 'error',
            enforcement: isValid ? 'allow' : 'block',
            message: msgIdx >= 0 ? cells[msgIdx] || '' : '',
          };
        });

        onChange({ ...table, inputs: newInputs, rows: newRows });
        toast.success(`Imported ${newRows.length} decision rows from CSV`);
      } catch {
        toast.error('Unable to parse CSV file.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleAddColumn = () => {
    const usedIds = new Set(table.inputs.map((c) => c.fieldId));
    const nextField = dataFields.find((f) => !usedIds.has(f.id)) || dataFields[0];
    const newCol: DecisionTableInputCol = {
      id: `col_${Date.now()}`,
      fieldId: nextField?.id || nextField?.name || '',
      label: nextField?.label || nextField?.name || 'Input Field',
    };
    onChange({
      ...table,
      inputs: [...table.inputs, newCol],
      rows: table.rows.map((r) => ({
        ...r,
        conditions: { ...r.conditions, [newCol.id]: '*' },
      })),
    });
  };

  const handleRemoveColumn = (colId: string) => {
    if (table.inputs.length <= 1) return;
    onChange({
      ...table,
      inputs: table.inputs.filter((c) => c.id !== colId),
      rows: table.rows.map((r) => {
        const nextConds = { ...r.conditions };
        delete nextConds[colId];
        return { ...r, conditions: nextConds };
      }),
    });
  };

  const handleChangeColumnField = (colId: string, fieldId: string) => {
    const matched = dataFields.find((f) => f.id === fieldId || f.name === fieldId);
    onChange({
      ...table,
      inputs: table.inputs.map((c) =>
        c.id === colId
          ? { ...c, fieldId, label: matched?.label || matched?.name || fieldId }
          : c
      ),
    });
  };

  const handleAddRow = () => {
    const defaultConds: Record<string, string> = {};
    table.inputs.forEach((c) => {
      defaultConds[c.id] = '*';
    });
    const newRow: DecisionTableRow = {
      id: `row_${Date.now()}`,
      description: '',
      conditions: defaultConds,
      valid: false,
      severity: 'error',
      enforcement: 'block',
      message: '',
    };
    onChange({ ...table, rows: [...table.rows, newRow] });
  };

  const handleUpdateRow = (rowId: string, patch: Partial<DecisionTableRow>) => {
    onChange({
      ...table,
      rows: table.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    });
  };

  const handleMoveRow = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= table.rows.length) return;
    const next = [...table.rows];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChange({ ...table, rows: next });
  };

  const handleRemoveRow = (rowId: string) => {
    onChange({ ...table, rows: table.rows.filter((r) => r.id !== rowId) });
  };

  return (
    <div className="space-y-3">
      {/* Top Bar: Hit Policy & Column Action */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-xl">
        <div className="flex items-center gap-2.5">
          <Table2 size={14} className="text-indigo-600 dark:text-indigo-400" />
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Match Mode:</span>
          <div className="inline-flex p-0.5 bg-zinc-200/70 dark:bg-zinc-800 rounded-md">
            <button
              type="button"
              onClick={() => onChange({ ...table, hitPolicy: 'first' })}
              className={cn(
                'px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer',
                table.hitPolicy === 'first'
                  ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              )}
            >
              First matching row
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...table, hitPolicy: 'collect' })}
              className={cn(
                'px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer',
                table.hitPolicy === 'collect'
                  ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              )}
            >
              Evaluate all rows
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportCsv}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-7 px-2.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 rounded-md flex items-center gap-1 transition-colors cursor-pointer"
            title="Import rows from a CSV spreadsheet"
          >
            <Upload size={11} />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-7 px-2.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 rounded-md flex items-center gap-1 transition-colors cursor-pointer"
            title="Export decision table as CSV"
          >
            <Download size={11} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleAddColumn}
            className="h-7 px-2.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 rounded-md flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Plus size={12} />
            <span>Add Input Column</span>
          </button>
        </div>
      </div>

      {/* Syntax Hint */}
      <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 px-1">
        <HelpCircle size={12} className="shrink-0 text-zinc-400" />
        <span>
          Cell shortcuts: <code className="px-1 bg-zinc-100 dark:bg-zinc-800 rounded">*</code> (any),{' '}
          <code className="px-1 bg-zinc-100 dark:bg-zinc-800 rounded">&gt; 1000</code>,{' '}
          <code className="px-1 bg-zinc-100 dark:bg-zinc-800 rounded">10..50</code> (range),{' '}
          <code className="px-1 bg-zinc-100 dark:bg-zinc-800 rounded">Gold, Platinum</code> (either)
        </span>
      </div>

      {/* Decision Matrix Table */}
      <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60">
              <th className="py-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 w-14">
                #
              </th>
              {table.inputs.map((col) => (
                <th
                  key={col.id}
                  className="py-2 px-2 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 border-l border-zinc-200/80 dark:border-zinc-800 min-w-[140px]"
                >
                  <div className="flex items-center gap-1">
                    <SearchableFieldSelect
                      fields={dataFields}
                      value={col.fieldId}
                      onChange={(nextFieldId) => handleChangeColumnField(col.id, nextFieldId)}
                      placeholder="Select field..."
                      primaryGroupLabel={primaryGroupLabel}
                      compact
                      className="flex-1 min-w-0"
                    />
                    {table.inputs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveColumn(col.id)}
                        className="p-1 text-zinc-400 hover:text-rose-500 rounded cursor-pointer"
                        title="Remove input column"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="py-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 border-l-2 border-indigo-200 dark:border-indigo-900/60 w-32">
                Outcome
              </th>
              <th className="py-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 border-l border-zinc-200/80 dark:border-zinc-800 min-w-[180px]">
                Message (if failed)
              </th>
              <th className="py-2 px-2 w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {table.rows.map((row, idx) => (
              <tr key={row.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/20">
                <td className="py-2 px-2 align-middle">
                  <div className="flex items-center gap-0.5 text-[11px] text-zinc-400">
                    <span className="w-4 font-mono">{idx + 1}</span>
                    <div className="flex flex-col">
                      <button
                        type="button"
                        onClick={() => handleMoveRow(idx, -1)}
                        disabled={idx === 0}
                        className="p-0.5 hover:text-zinc-700 disabled:opacity-30 cursor-pointer"
                        title="Move row up"
                      >
                        <ArrowUp size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveRow(idx, 1)}
                        disabled={idx === table.rows.length - 1}
                        className="p-0.5 hover:text-zinc-700 disabled:opacity-30 cursor-pointer"
                        title="Move row down"
                      >
                        <ArrowDown size={10} />
                      </button>
                    </div>
                  </div>
                </td>

                {table.inputs.map((col) => (
                  <td
                    key={col.id}
                    className="py-1.5 px-2 border-l border-zinc-100 dark:border-zinc-800/80 align-middle"
                  >
                    <input
                      type="text"
                      value={row.conditions?.[col.id] ?? '*'}
                      onChange={(e) =>
                        handleUpdateRow(row.id, {
                          conditions: { ...row.conditions, [col.id]: e.target.value },
                        })
                      }
                      placeholder="*"
                      className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-md px-2 text-xs font-mono text-zinc-800 dark:text-zinc-200"
                    />
                  </td>
                ))}

                <td className="py-1.5 px-2 border-l-2 border-indigo-200/80 dark:border-indigo-900/60 align-middle">
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateRow(row.id, {
                        valid: !row.valid,
                        enforcement: !row.valid ? 'allow' : 'block',
                      })
                    }
                    className={cn(
                      'w-full h-8 px-2 rounded-md border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                      row.valid
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400'
                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-400'
                    )}
                  >
                    {row.valid ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                    <span>{row.valid ? 'Valid' : 'Fail'}</span>
                  </button>
                </td>

                <td className="py-1.5 px-2 border-l border-zinc-100 dark:border-zinc-800/80 align-middle">
                  <input
                    type="text"
                    value={row.message || ''}
                    disabled={row.valid}
                    onChange={(e) => handleUpdateRow(row.id, { message: e.target.value })}
                    placeholder={row.valid ? 'No message (valid)' : 'Reason shown to user...'}
                    className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 focus:outline-none disabled:opacity-45 rounded-md px-2 text-xs text-zinc-800 dark:text-zinc-200"
                  />
                </td>

                <td className="py-1.5 px-2 text-right align-middle">
                  <button
                    type="button"
                    onClick={() => handleRemoveRow(row.id)}
                    className="p-1 text-zinc-400 hover:text-rose-500 rounded cursor-pointer"
                    title="Delete row"
                  >
                    <Trash2 size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer: Add Row & Default Fallback */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={handleAddRow}
          className="h-8 px-3 text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus size={13} />
          <span>Add Rule Row</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
          <span>If no row matches:</span>
          <select
            value={table.defaultValid ? 'valid' : 'invalid'}
            onChange={(e) => onChange({ ...table, defaultValid: e.target.value === 'valid' })}
            className="h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="valid">Allow save (Valid)</option>
            <option value="invalid">Fail rule (Invalid)</option>
          </select>
        </div>
      </div>
    </div>
  );
};
