import React, { useEffect, useState } from 'react';
import {
  FileText,
  Eye,
  FilePlus2,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  X,
} from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch, interpolateRecordTokens } from './api';
import type { DocumentTemplateBlockConfig, PlatformBlockRuntimeProps } from './types';

export const DocumentTemplateBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  moduleId,
  recordData,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: DocumentTemplateBlockConfig = (field.documentTemplateConfig as DocumentTemplateBlockConfig) || {};

  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(cfg.templateId || '');
  const [generatedDocs, setGeneratedDocs] = useState<any[]>([]);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cfg.templateId) setSelectedTemplateId(cfg.templateId);
  }, [cfg.templateId]);

  useEffect(() => {
    if (editMode) return;
    let active = true;
    (async () => {
      try {
        const res = await platformApiFetch<any>(tenantId, '/api/content/templates');
        const list = Array.isArray(res) ? res : Array.isArray(res?.templates) ? res.templates : [];
        if (active) {
          setTemplates(list);
          if (!selectedTemplateId && list[0]?.id) setSelectedTemplateId(list[0].id);
        }
      } catch {
        // Non-fatal
      }
      if (recordId && cfg.showHistory !== false) {
        try {
          const dRes = await platformApiFetch<any>(
            tenantId,
            `/api/content/documents?recordId=${encodeURIComponent(recordId)}`
          );
          const docs = Array.isArray(dRes) ? dRes : Array.isArray(dRes?.documents) ? dRes.documents : [];
          if (active) setGeneratedDocs(docs.slice(0, 6));
        } catch {
          // Non-fatal
        }
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, recordId, editMode]);

  const handlePreview = async () => {
    if (!selectedTemplateId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiFetch<any>(tenantId, `/api/content/templates/${selectedTemplateId}/render`, {
        method: 'POST',
        body: JSON.stringify({
          recordId: recordId || undefined,
          data: recordData || {},
          format: 'html',
          brandKitId: cfg.brandKitId || undefined,
        }),
      });
      setPreviewTitle(res?.templateName || 'Document Preview');
      setPreviewHtml(res?.html || '<p>No preview content returned.</p>');
    } catch (e: any) {
      setError(e.message || 'Failed to render template preview');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
    if (!selectedTemplateId || readonly) return;
    setGenerating(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const customName = cfg.defaultFileNamePattern
        ? interpolateRecordTokens(cfg.defaultFileNamePattern, recordData, recordId)
        : undefined;
      const doc = await platformApiFetch<any>(tenantId, `/api/content/templates/${selectedTemplateId}/generate`, {
        method: 'POST',
        body: JSON.stringify({
          recordId: recordId || undefined,
          moduleId: moduleId || undefined,
          data: recordData || {},
          name: customName || undefined,
          brandKitId: cfg.brandKitId || undefined,
        }),
      });
      setGeneratedDocs((prev) => [doc, ...prev].slice(0, 8));
      setSuccessMsg(`Generated "${doc?.name || 'Document'}"`);
    } catch (e: any) {
      setError(e.message || 'Failed to generate document');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadHtml = (doc: any) => {
    const html = doc?.content || previewHtml || '';
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(doc?.name || 'document').replace(/[^a-z0-9_\-.]/gi, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <FileText size={16} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
              {field.label || 'Document Generator'}
            </div>
            <div className="text-[10px] text-zinc-500 truncate">
              {cfg.templateName || (cfg.templateId ? `Template linked` : 'Content Studio • Select template in Inspector')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300">
            Preview
          </span>
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-indigo-600 text-white">
            Generate
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <FileText size={15} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
              {field.label || 'Document Generator'}
            </div>
            <div className="text-[10px] text-zinc-500">Content Studio • Live Record Merge</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(cfg.allowTemplateSwitch !== false || !cfg.templateId) && templates.length > 0 && (
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="px-2.5 py-1.5 text-[11px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 max-w-[180px]"
            >
              <option value="">Select Template...</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          {cfg.showPreview !== false && (
            <button
              type="button"
              disabled={!selectedTemplateId || loading}
              onClick={handlePreview}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 disabled:opacity-50 flex items-center gap-1"
            >
              {loading ? <Loader2 size={12} className="animate-spin" /> : <Eye size={12} />}
              Preview
            </button>
          )}
          {!readonly && (
            <button
              type="button"
              disabled={!selectedTemplateId || generating}
              onClick={handleGenerate}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 flex items-center gap-1 shadow-xs"
            >
              {generating ? <Loader2 size={12} className="animate-spin" /> : <FilePlus2 size={12} />}
              Generate
            </button>
          )}
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] flex items-center gap-2">
            <CheckCircle2 size={13} /> <span>{successMsg}</span>
          </div>
        )}

        {previewHtml && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            <div className="px-3 py-2 bg-zinc-100 dark:bg-zinc-900 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800">
              <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-200">{previewTitle}</span>
              <button
                type="button"
                onClick={() => setPreviewHtml(null)}
                className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
              >
                <X size={13} />
              </button>
            </div>
            <iframe
              title={previewTitle}
              srcDoc={previewHtml}
              sandbox="allow-same-origin"
              className="w-full h-72 bg-white"
            />
          </div>
        )}

        {cfg.showHistory !== false && generatedDocs.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
              <Clock size={11} /> Generated Documents ({generatedDocs.length})
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              {generatedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                      {doc.name}
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      v{doc.templateVersion || 1} • {doc.createdAt ? new Date(doc.createdAt).toLocaleString() : 'Just now'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {doc.content && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewTitle(doc.name);
                          setPreviewHtml(doc.content);
                        }}
                        className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-indigo-500/10"
                        title="Preview"
                      >
                        <Eye size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadHtml(doc)}
                      className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-indigo-500/10"
                      title="Download"
                    >
                      <Download size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
