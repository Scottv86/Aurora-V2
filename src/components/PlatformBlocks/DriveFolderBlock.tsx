import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FolderOpen,
  UploadCloud,
  File,
  FileText,
  Image as ImageIcon,
  Download,
  Trash2,
  Loader2,
  Shield,
  Search,
  AlertCircle,
} from 'lucide-react';
import { API_BASE_URL } from '../../config';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { DriveFolderBlockConfig, PlatformBlockRuntimeProps } from './types';

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const DriveFolderBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  moduleId,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: DriveFolderBlockConfig = (field.driveFolderConfig as DriveFolderBlockConfig) || {};

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    if (editMode || !recordId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiFetch<any>(tenantId, `/api/documents/record/${recordId}`);
      const list = Array.isArray(res?.documents) ? res.documents : Array.isArray(res) ? res : [];
      setDocs(list);
    } catch (e: any) {
      setError(e.message || 'Unable to load Drive folder documents');
    } finally {
      setLoading(false);
    }
  }, [tenantId, recordId, editMode]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || readonly) return;
    setUploading(true);
    setError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || '');
          resolve(raw.includes(',') ? raw.split(',')[1] : raw);
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      await platformApiFetch(tenantId, '/api/documents/upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          contentBase64: base64,
          classification: cfg.defaultClassification || 'Internal',
          documentType: cfg.documentType || 'General',
          sourceType: 'RECORD_DRIVE_BLOCK',
          moduleId: moduleId || undefined,
          recordId: recordId || undefined,
          fieldId: field.id,
          analyzeWithAi: cfg.enableAiOcr !== false,
        }),
      });
      await loadDocs();
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (docId: string) => {
    if (readonly || !cfg.allowDelete) return;
    try {
      await platformApiFetch(tenantId, `/api/documents/${docId}`, { method: 'DELETE' });
      setDocs((prev) => prev.filter((d) => d.id !== docId));
    } catch (err: any) {
      setError(err.message || 'Failed to delete document');
    }
  };

  const filteredDocs = docs.filter((d) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return String(d.filename || d.name || '').toLowerCase().includes(q);
  });

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <FolderOpen size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || cfg.folderLabel || 'Drive Folder'}
              </div>
              <div className="text-[10px] text-zinc-500">
                Record-scoped Drive Vault • {cfg.defaultClassification || 'Internal'} • AI OCR {cfg.enableAiOcr !== false ? 'On' : 'Off'}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300">
            Drive
          </span>
        </div>
        <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 py-2.5 text-center text-[10px] text-zinc-500">
          Drop files or browse record documents with versioning & compliance
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <FolderOpen size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || cfg.folderLabel || 'Drive Folder'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {docs.length} {docs.length === 1 ? 'file' : 'files'} • {cfg.defaultClassification || 'Internal'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {docs.length > 0 && (
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter files..."
                className="pl-7 pr-2.5 py-1 text-[11px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 w-32"
              />
            </div>
          )}
          {!readonly && cfg.allowUpload !== false && recordId && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept={cfg.acceptedExtensions || undefined}
                onChange={handleFileSelect}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
              >
                {uploading ? <Loader2 size={12} className="animate-spin" /> : <UploadCloud size={12} />}
                {uploading ? 'Uploading...' : 'Upload'}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="p-3.5 space-y-2.5">
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}

        {!recordId ? (
          <div className="py-5 text-center text-xs text-zinc-400">
            Save this record first to upload and manage Drive files.
          </div>
        ) : loading && docs.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 size={13} className="animate-spin" /> Loading files...
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="py-6 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
            No documents in this record folder yet.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {filteredDocs.map((doc) => {
              const mime = String(doc.mimeType || '');
              const Icon = mime.startsWith('image/') ? ImageIcon : mime.includes('pdf') ? FileText : File;
              return (
                <div
                  key={doc.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center text-zinc-500 shrink-0">
                      <Icon size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{doc.filename || doc.name}</span>
                        {doc.legalHold && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9px] font-bold inline-flex items-center gap-0.5 shrink-0">
                            <Shield size={9} /> Legal Hold
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {formatBytes(doc.sizeBytes || doc.size)}
                        {doc.classification ? ` • ${doc.classification}` : ''}
                        {doc.createdAt ? ` • ${new Date(doc.createdAt).toLocaleDateString()}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={`${API_BASE_URL}/api/documents/stream/${doc.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-indigo-500/10"
                      title="Download / View"
                    >
                      <Download size={13} />
                    </a>
                    {!readonly && cfg.allowDelete && !doc.legalHold && (
                      <button
                        type="button"
                        onClick={() => handleDelete(doc.id)}
                        className="p-1.5 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
