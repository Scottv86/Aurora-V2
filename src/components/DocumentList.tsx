import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Download, 
  Eye, 
  Mail, 
  Trash2, 
  Search, 
  Filter, 
  Plus,
  X
} from 'lucide-react';
import { cn } from '../lib/utils';
import { GeneratedDocument, DocumentTemplate } from '../types/platform';
import { DocumentService } from '../services/documentService';
import { sanitizeHtml } from '../lib/sanitizeHtml';
import { usePlatform } from '../hooks/usePlatform';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { PageLoader } from './UI/PageLoader';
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
  onGenerateNew
}) => {
  const { tenant } = usePlatform();
  const [documents, setDocuments] = useState<GeneratedDocument[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<GeneratedDocument | null>(null);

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
        DocumentService.getTemplates(tenant.id, moduleId)
      ]);
      setDocuments(docs);
      setTemplates(tmpls);
    } catch (error) {
      console.error('Error loading documents:', error);
      toast.error('Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  const filteredDocs = documents.filter(doc => 
    doc.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleDeleteDocument = async (docId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this document?')) return;
    try {
      await DocumentService.deleteDocument(tenant?.id || 'default', docId);
      toast.success('Document deleted');
      setDocuments(prev => prev.filter(d => d.id !== docId));
    } catch (error) {
      console.error('Error deleting document:', error);
      toast.error('Failed to delete document');
    }
  };

  const formatDocDate = (dateVal: any, formatPattern: string) => {
    if (!dateVal) return 'N/A';
    try {
      let d: Date;
      if (typeof dateVal === 'object' && dateVal !== null && 'seconds' in dateVal) {
        d = new Date(dateVal.seconds * 1000);
      } else if (typeof dateVal === 'string' || typeof dateVal === 'number') {
        d = new Date(dateVal);
      } else {
        return 'N/A';
      }
      if (isNaN(d.getTime())) return 'N/A';
      return format(d, formatPattern);
    } catch (e) {
      return 'N/A';
    }
  };

  const getStatusColor = (status: GeneratedDocument['status'] | string) => {
    switch (status) {
      case 'Draft': return 'bg-zinc-800 text-zinc-400 border-zinc-700';
      case 'Final': return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
      case 'Issued': return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
      case 'Approved': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'Generated': return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
      case 'Signed': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      default: return 'bg-zinc-800 text-zinc-400 border-zinc-700';
    }
  };

  if (loading) {
    return (
      <PageLoader variant="compact" label="Loading documents..." className="py-12" />
    );
  }

  return (
    <div className="space-y-6 text-zinc-200">
      <div className="flex items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Search documents..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-8 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-colors">
            <Filter className="w-4 h-4 text-zinc-400" />
          </button>
          {onGenerateNew && (
            <button
              onClick={onGenerateNew}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium shadow-lg shadow-indigo-500/20"
            >
              <Plus className="w-4 h-4" />
              Generate
            </button>
          )}
        </div>
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-900/30 border-b border-zinc-800">
              <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-widest">Document Name</th>
              <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-widest">Status</th>
              <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-widest">Generated</th>
              <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-widest">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {filteredDocs.length > 0 ? (
              filteredDocs.map((doc: GeneratedDocument) => (
                <tr key={doc.id} className="hover:bg-zinc-800/30 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-zinc-800 rounded-lg group-hover:bg-indigo-500/10 transition-colors">
                        <FileText className="w-5 h-5 text-zinc-400 group-hover:text-indigo-400" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white group-hover:text-indigo-400 transition-colors">{doc.name}</p>
                        <p className="text-xs text-zinc-500">
                          Template: {templates.find(t => t.id === doc.templateId)?.name || 'Unknown'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                      getStatusColor(doc.status)
                    )}>
                      {doc.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="text-sm text-zinc-300">
                        {formatDocDate(doc.generatedAt, 'MMM d, yyyy')}
                      </span>
                      <span className="text-xs text-zinc-500">
                        {formatDocDate(doc.generatedAt, 'h:mm a')}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => setSelectedDoc(doc)}
                        className="p-2 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg transition-colors"
                        title="View"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button className="p-2 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg transition-colors" title="Download">
                        <Download className="w-4 h-4" />
                      </button>
                      <button className="p-2 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg transition-colors" title="Email">
                        <Mail className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={(e) => handleDeleteDocument(doc.id, e)}
                        className="p-2 hover:bg-red-500/10 text-zinc-400 hover:text-red-400 rounded-lg transition-colors" 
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
                  <div className="flex flex-col items-center gap-3">
                    <div className="p-4 bg-zinc-900 rounded-full">
                      <FileText className="w-8 h-8 text-zinc-700" />
                    </div>
                    <p className="text-zinc-500 font-bold">No documents generated yet</p>
                    <button 
                      onClick={onGenerateNew}
                      className="text-indigo-400 text-sm font-bold hover:text-indigo-300 transition-colors"
                    >
                      Generate your first document
                    </button>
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
            <div className="max-w-4xl mx-auto bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-xl rounded-xl p-8 sm:p-12 min-h-[1056px] prose dark:prose-invert prose-indigo text-zinc-800 dark:text-zinc-200">
              <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(selectedDoc.content) }} />
            </div>
          )}
        </div>
        <AuroraModalFooter>
          <button
            type="button"
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Download PDF
          </button>
          <button
            type="button"
            className={AURORA_MODAL_PRIMARY_BTN}
          >
            Email Document
          </button>
        </AuroraModalFooter>
      </AuroraModal>
    </div>
  );
};

