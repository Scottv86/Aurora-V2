import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Download,
  Eye,
  Mail,
  Trash2,
  Search,
  Plus,
  X,
  Printer,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { GeneratedDocument, DocumentTemplate } from '../types/platform';
import { DocumentService } from '../services/documentService';
import { sanitizeHtml } from '../lib/sanitizeHtml';
import { usePlatform } from '../hooks/usePlatform';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { PageLoader } from './UI/PageLoader';
import { DeleteConfirmationModal } from './Common/DeleteConfirmationModal';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from './UI/AuroraModal';

interface DocumentListProps {
  recordId?: string;
  moduleId?: string;
  onGenerateNew?: () => void;
}

export const DocumentList: React.FC<DocumentListProps> = ({
  recordId,
  moduleId,
  onGenerateNew,
}) => {
  const { tenant } = usePlatform();
  const [documents, setDocuments] = useState<GeneratedDocument[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedDoc, setSelectedDoc] = useState<GeneratedDocument | null>(null);
  const [docToDelete, setDocToDelete] = useState<GeneratedDocument | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (tenant) {
      loadData();
    }
  }, [tenant, recordId]);

  const loadData = async () => {
    if (!tenant) return;
    setLoading(true);
    try {
      const [docs, tmpls] = await Promise.all([
        DocumentService.getDocuments(tenant.id, recordId),
        DocumentService.getTemplates(tenant.id, moduleId).catch((): DocumentTemplate[] => []),
      ]);
      setDocuments(docs);
      setTemplates(tmpls);
    } catch (error) {
      console.error('Error loading documents:', error);
      toast.error('Failed to load generated documents');
    } finally {
      setLoading(false);
    }
  };

  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      const matchesSearch = doc.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus =
        statusFilter === 'all' || String(doc.status || '').toLowerCase() === statusFilter.toLowerCase();
      return matchesSearch && matchesStatus;
    });
  }, [documents, searchQuery, statusFilter]);

  const confirmDeleteDocument = async () => {
    if (!docToDelete || !tenant?.id) return;
    setIsDeleting(true);
    try {
      await DocumentService.deleteDocument(tenant.id, docToDelete.id);
      toast.success('Document deleted');
      setDocuments((prev) => prev.filter((d) => d.id !== docToDelete.id));
    } catch (error: any) {
      console.error('Error deleting document:', error);
      toast.error(error?.message || 'Failed to delete document');
    } finally {
      setIsDeleting(false);
      setDocToDelete(null);
    }
  };

  const handleDownloadDocument = (doc: GeneratedDocument, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${doc.name}</title><style>body{font-family:Inter,-apple-system,sans-serif;max-width:800px;margin:40px auto;padding:0 24px;color:#18181b;line-height:1.6;}@media print{body{margin:0;max-width:none;}}</style></head><body>${sanitizeHtml(doc.content || '')}</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Document downloaded');
  };

  const handlePrintPdf = (doc: GeneratedDocument) => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      toast.error('Please allow pop-ups to print or save as PDF');
      return;
    }
    win.document.write(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${doc.name}</title><style>body{font-family:Inter,-apple-system,sans-serif;max-width:800px;margin:32px auto;padding:0 24px;color:#18181b;line-height:1.6;}@media print{body{margin:0;padding:12mm;max-width:none;}}</style></head><body>${sanitizeHtml(doc.content || '')}</body></html>`
    );
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const handleEmailDocument = (doc: GeneratedDocument, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const plainText = (doc.content || '').replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
    const subject = encodeURIComponent(doc.name);
    const body = encodeURIComponent(plainText.slice(0, 1500));
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
    toast.success('Opened email draft');
  };

  const formatDocDate = (dateVal: any, formatPattern: string) => {
    if (!dateVal) return '—';
    try {
      const d =
        typeof dateVal === 'object' && dateVal !== null && 'seconds' in dateVal
          ? new Date(dateVal.seconds * 1000)
          : new Date(dateVal);
      if (isNaN(d.getTime())) return '—';
      return format(d, formatPattern);
    } catch {
      return '—';
    }
  };

  const getStatusClasses = (status: GeneratedDocument['status'] | string) => {
    switch (String(status).toLowerCase()) {
      case 'final':
      case 'generated':
        return 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-500/20';
      case 'issued':
      case 'published':
        return 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/20';
      case 'approved':
      case 'signed':
        return 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20';
      default:
        return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700';
    }
  };

  if (loading) {
    return <PageLoader variant="compact" label="Loading documents..." className="py-12" />;
  }

  return (
    <div className="space-y-4 text-zinc-900 dark:text-zinc-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
          <input
            type="text"
            placeholder="Search generated documents..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 w-full pl-9 pr-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="all">All statuses</option>
            <option value="Draft">Draft</option>
            <option value="Generated">Generated</option>
            <option value="Signed">Signed</option>
            <option value="Published">Published</option>
          </select>
          {onGenerateNew && (
            <button
              type="button"
              onClick={onGenerateNew}
              className="h-9 flex items-center gap-1.5 px-3.5 bg-indigo-600 text-white text-xs rounded-lg hover:bg-indigo-700 transition-colors font-medium shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Generate</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <th className="px-5 py-3 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Document
              </th>
              <th className="px-5 py-3 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Status
              </th>
              <th className="px-5 py-3 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Generated
              </th>
              <th className="px-5 py-3 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {filteredDocs.length > 0 ? (
              filteredDocs.map((doc) => (
                <tr
                  key={doc.id}
                  onClick={() => setSelectedDoc(doc)}
                  className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors group cursor-pointer"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-zinc-100 dark:bg-zinc-800 rounded-lg group-hover:bg-indigo-50 dark:group-hover:bg-indigo-500/15 transition-colors">
                        <FileText className="w-4 h-4 text-zinc-500 dark:text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                          {doc.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Template: {templates.find((t) => t.id === doc.templateId)?.name || 'Custom'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={cn(
                        'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border',
                        getStatusClasses(doc.status)
                      )}
                    >
                      {doc.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-col">
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {formatDocDate(doc.generatedAt, 'MMM d, yyyy')}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {formatDocDate(doc.generatedAt, 'h:mm a')}
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedDoc(doc)}
                        className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                        title="Preview"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDownloadDocument(doc, e)}
                        className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                        title="Download HTML"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleEmailDocument(doc, e)}
                        className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                        title="Email document"
                      >
                        <Mail className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDocToDelete(doc)}
                        className="p-1.5 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center">
                  <div className="flex flex-col items-center gap-2.5">
                    <div className="p-3 bg-zinc-100 dark:bg-zinc-800 rounded-full">
                      <FileText className="w-6 h-6 text-zinc-400 dark:text-zinc-500" />
                    </div>
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      No documents generated yet
                    </p>
                    {onGenerateNew && (
                      <button
                        type="button"
                        onClick={onGenerateNew}
                        className="text-indigo-600 dark:text-indigo-400 text-xs font-medium hover:underline cursor-pointer"
                      >
                        Generate your first document
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Document Preview Modal */}
      <AuroraModal
        isOpen={Boolean(selectedDoc)}
        onClose={() => setSelectedDoc(null)}
        className="max-w-5xl h-[90vh]"
      >
        <AuroraModalHeader
          title={selectedDoc?.name || 'Document Preview'}
          icon={<FileText className="w-4 h-4" />}
          tone="indigo"
          onClose={() => setSelectedDoc(null)}
        />
        <div className="flex-1 overflow-y-auto p-8 sm:p-12 bg-zinc-50 dark:bg-zinc-900 custom-scrollbar">
          {selectedDoc && (
            <div className="max-w-4xl mx-auto bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-lg rounded-xl p-8 sm:p-12 min-h-[800px] prose dark:prose-invert prose-indigo text-zinc-800 dark:text-zinc-200">
              <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(selectedDoc.content || '') }} />
            </div>
          )}
        </div>
        <AuroraModalFooter>
          <button
            type="button"
            onClick={() => selectedDoc && handleDownloadDocument(selectedDoc)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            <Download className="w-3.5 h-3.5" />
            Download HTML
          </button>
          <button
            type="button"
            onClick={() => selectedDoc && handlePrintPdf(selectedDoc)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={() => selectedDoc && handleEmailDocument(selectedDoc)}
            className={AURORA_MODAL_PRIMARY_BTN}
          >
            <Mail className="w-3.5 h-3.5" />
            Email Document
          </button>
        </AuroraModalFooter>
      </AuroraModal>

      <DeleteConfirmationModal
        isOpen={Boolean(docToDelete)}
        onClose={() => setDocToDelete(null)}
        onConfirm={confirmDeleteDocument}
        title="Delete Generated Document"
        description="Are you sure you want to permanently delete this generated document?"
        itemName={docToDelete?.name}
        isDeleting={isDeleting}
      />
    </div>
  );
};
