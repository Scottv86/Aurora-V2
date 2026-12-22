import React, { useState, useMemo } from 'react';
import { Upload, FileSpreadsheet, Check, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../UI/AuroraModal';

interface InferredColumn {
  include: boolean;
  id: string;
  label: string;
  type: string;
  sampleValues: string[];
  options?: string[];
}

interface CsvSchemaImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingFieldIds: string[];
  onImportFields: (fields: Array<{ id: string; label: string; type: string; options?: string[] }>) => void;
}

const SUPPORTED_TYPES = [
  { id: 'text', label: 'Short Text' },
  { id: 'longText', label: 'Long Text' },
  { id: 'number', label: 'Number' },
  { id: 'currency', label: 'Currency' },
  { id: 'date', label: 'Date' },
  { id: 'email', label: 'Email' },
  { id: 'url', label: 'URL' },
  { id: 'checkbox', label: 'Checkbox' },
  { id: 'select', label: 'Dropdown' },
];

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if ((ch === ',' || ch === '\t') && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function inferFieldType(samples: string[]): { type: string; options?: string[] } {
  const nonEmpty = samples.map((s) => s.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return { type: 'text' };

  if (nonEmpty.every((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))) return { type: 'email' };
  if (nonEmpty.every((v) => /^https?:\/\//i.test(v))) return { type: 'url' };
  if (nonEmpty.every((v) => /^(true|false|yes|no|0|1)$/i.test(v))) return { type: 'checkbox' };
  if (nonEmpty.every((v) => /^\$[\d,.]+$/.test(v))) return { type: 'currency' };
  if (nonEmpty.every((v) => /^-?[\d,.]+$/.test(v))) return { type: 'number' };
  if (nonEmpty.every((v) => /^\d{4}-\d{2}-\d{2}/.test(v) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(v))) return { type: 'date' };
  if (nonEmpty.some((v) => v.length > 100)) return { type: 'longText' };

  const unique = Array.from(new Set(nonEmpty));
  if (nonEmpty.length >= 4 && unique.length >= 2 && unique.length <= 6 && unique.length <= nonEmpty.length / 2) {
    return { type: 'select', options: unique };
  }
  return { type: 'text' };
}

export const CsvSchemaImporterModal: React.FC<CsvSchemaImporterModalProps> = ({
  isOpen,
  onClose,
  existingFieldIds,
  onImportFields,
}) => {
  const [rawCsv, setRawCsv] = useState('');
  const [columns, setColumns] = useState<InferredColumn[]>([]);

  const parseAndInfer = (text: string) => {
    setRawCsv(text);
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setColumns([]);
      return;
    }
    const headers = parseCsvLine(lines[0]).filter(Boolean);
    const dataRows = lines.slice(1, 21).map(parseCsvLine);
    const existingSet = new Set(existingFieldIds);

    const nextCols: InferredColumn[] = headers.map((h, idx) => {
      const samples = dataRows.map((r) => r[idx] || '').filter(Boolean);
      const inferred = inferFieldType(samples);
      const baseId = h
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || `column_${idx + 1}`;
      const uniqueId = existingSet.has(baseId) ? `${baseId}_${idx + 1}` : baseId;
      return {
        include: true,
        id: uniqueId,
        label: h,
        type: inferred.type,
        sampleValues: samples.slice(0, 3),
        options: inferred.options,
      };
    });
    setColumns(nextCols);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        parseAndInfer(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const selectedCount = useMemo(() => columns.filter((c) => c.include).length, [columns]);

  const handleConfirm = () => {
    const chosen = columns.filter((c) => c.include && c.label.trim());
    if (chosen.length === 0) {
      toast.error('Select at least one column to import.');
      return;
    }
    onImportFields(
      chosen.map((c) => ({
        id: c.id,
        label: c.label.trim(),
        type: c.type,
        ...(c.options ? { options: c.options } : {}),
      }))
    );
    toast.success(`Added ${chosen.length} ${chosen.length === 1 ? 'field' : 'fields'} from CSV.`);
    setRawCsv('');
    setColumns([]);
    onClose();
  };

  return (
    <AuroraModal isOpen={isOpen} onClose={onClose} className="max-w-3xl max-h-[86vh]">
      <AuroraModalHeader
        title="Import Fields from CSV"
        subtitle="Upload a CSV or paste spreadsheet rows to auto-generate fields"
        icon={<FileSpreadsheet size={18} />}
        tone="indigo"
        onClose={onClose}
      />

      <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-indigo-300 dark:border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-500/10 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors cursor-pointer">
            <Upload size={14} />
            <span>Choose CSV File</span>
            <input type="file" accept=".csv,.tsv,.txt" onChange={handleFileChange} className="hidden" />
          </label>
          <span className="text-xs text-zinc-400 text-center">or paste CSV headers &amp; sample rows below</span>
        </div>

        <textarea
          value={rawCsv}
          onChange={(e) => parseAndInfer(e.target.value)}
          rows={4}
          placeholder={`Customer Name,Email,Contract Value,Renewal Date,Status\nAcme Corp,ops@acme.com,$45000,2026-09-01,Active`}
          className="w-full p-3 text-xs font-mono rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        />

        {columns.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Detected Columns ({selectedCount} of {columns.length} selected)
              </h3>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden divide-y divide-zinc-100 dark:divide-zinc-800">
              {columns.map((col, idx) => (
                <div key={col.id} className="flex items-center gap-3 px-3.5 py-2.5 bg-white dark:bg-zinc-900 text-xs">
                  <input
                    type="checkbox"
                    checked={col.include}
                    onChange={(e) =>
                      setColumns((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, include: e.target.checked } : c))
                      )
                    }
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={col.label}
                    onChange={(e) =>
                      setColumns((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c))
                      )
                    }
                    className="flex-1 min-w-[120px] px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-zinc-900 dark:text-zinc-100 font-medium"
                  />
                  <select
                    value={col.type}
                    onChange={(e) =>
                      setColumns((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, type: e.target.value } : c))
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 text-xs"
                  >
                    {SUPPORTED_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <span className="hidden md:inline-block max-w-[160px] truncate text-[11px] text-zinc-400">
                    {col.sampleValues.join(', ') || 'No sample'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <AuroraModalFooter>
        <button type="button" onClick={onClose} className={AURORA_MODAL_CANCEL_BTN}>
          Cancel
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={selectedCount === 0}
          className={AURORA_MODAL_PRIMARY_BTN}
        >
          {selectedCount > 0 ? <Plus size={14} /> : <Check size={14} />}
          <span>Add {selectedCount || ''} {selectedCount === 1 ? 'Field' : 'Fields'}</span>
        </button>
      </AuroraModalFooter>
    </AuroraModal>
  );
};
