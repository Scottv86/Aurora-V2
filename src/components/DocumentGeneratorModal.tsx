import React, { useState, useEffect, useMemo } from 'react';
import { compileBlocksToHTML, evaluateMergePipes } from './ContentBuilder/contentCompiler';
import {
  FileText,
  Sparkles,
  Eye,
  Zap,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { DocumentTemplate, GeneratedDocument } from '../types/platform';
import { DocumentService } from '../services/documentService';
import { usePlatform } from '../hooks/usePlatform';
import { toast } from 'sonner';
import { sanitizeHtml } from '../lib/sanitizeHtml';
import { PageLoader } from './UI/PageLoader';
import { AuroraSpinner } from './UI/Primitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from './UI/AuroraModal';

interface DocumentGeneratorModalProps {
  recordData: any;
  moduleId: string;
  isOpen: boolean;
  onClose: () => void;
  onGenerated?: (doc: GeneratedDocument) => void;
}

export const DocumentGeneratorModal: React.FC<DocumentGeneratorModalProps> = ({
  recordData,
  moduleId,
  isOpen,
  onClose,
  onGenerated
}) => {
  const { tenant, user } = usePlatform();
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (isOpen && tenant) {
      loadTemplates();
    }
  }, [isOpen, tenant, moduleId]);

  const loadTemplates = async () => {
    if (!tenant) return;
    setLoading(true);
    try {
      const tmpls = await DocumentService.getTemplates(tenant.id, moduleId);
      const published = tmpls.filter(t => t.status === 'Published');
      const docTemplates = published.filter(t => (t.type || 'letter') === 'letter' || (t.type || 'letter') === 'page');
      setTemplates(docTemplates.length ? docTemplates : published);
    } catch (error) {
      console.error('Error loading content templates:', error);
      toast.error('Failed to load content templates');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
    if (!tenant || !user || !selectedTemplate) return;
    setGenerating(true);
    try {
      const doc = await DocumentService.generateDocument(tenant.id, selectedTemplate, recordData, user.id);
      toast.success('Document generated successfully');
      onGenerated?.(doc);
      onClose();
    } catch (error) {
      console.error('Error generating document:', error);
      toast.error('Failed to generate document');
    } finally {
      setGenerating(false);
    }
  };

  const mergedPreviewHtml = useMemo(() => {
    if (!selectedTemplate) return '';
    const data = recordData || {};
    if (selectedTemplate.blocks && selectedTemplate.blocks.length > 0) {
      return compileBlocksToHTML(selectedTemplate.blocks, {
        globalFont: selectedTemplate.fontFamily || 'Inter',
        data,
        evaluateConditions: true,
        highlightVariables: false,
      });
    }
    return evaluateMergePipes(selectedTemplate.content || '', data, false);
  }, [selectedTemplate, recordData]);

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={generating ? () => {} : onClose}
      closeOnBackdropClick={!generating}
      className="max-w-4xl h-[80vh]"
    >
      <AuroraModalHeader
        title="Generate Document"
        subtitle="Select a published template to merge with current record data"
        icon={<Zap className="w-4 h-4" />}
        tone="indigo"
        onClose={onClose}
        closeDisabled={generating}
      />

        <div className="flex-1 flex overflow-hidden">
          {/* Template Selection */}
          <div className="w-1/3 border-r border-zinc-200 dark:border-zinc-800 overflow-y-auto p-6 bg-zinc-50/50 dark:bg-zinc-950/60">
            <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-4">
              Select Template
            </h4>
            <div className="space-y-3">
              {loading ? (
                <PageLoader variant="compact" label="Loading templates..." className="py-12" />
              ) : templates.length > 0 ? (
                templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTemplate(t)}
                    className={cn(
                      "w-full flex items-center gap-3 p-4 rounded-xl border transition-all text-left group cursor-pointer",
                      selectedTemplate?.id === t.id 
                        ? "bg-white dark:bg-zinc-900 border-indigo-500 shadow-sm ring-2 ring-indigo-500/20" 
                        : "bg-white/70 dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-white dark:hover:bg-zinc-900"
                    )}
                  >
                    <div className={cn(
                      "p-2 rounded-lg transition-colors",
                      selectedTemplate?.id === t.id ? "bg-indigo-500/10" : "bg-zinc-100 dark:bg-zinc-800 group-hover:bg-indigo-500/10"
                    )}>
                      <FileText className={cn(
                        "w-4 h-4 transition-colors",
                        selectedTemplate?.id === t.id ? "text-indigo-600 dark:text-indigo-400" : "text-zinc-500 group-hover:text-indigo-500 dark:group-hover:text-indigo-400"
                      )} />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-zinc-900 dark:text-white">{t.name}</p>
                      <p className="text-xs text-zinc-500">v{t.version}</p>
                    </div>
                  </button>
                ))
              ) : (
                <div className="text-center py-12">
                  <p className="text-sm text-zinc-500">No published templates found.</p>
                </div>
              )}
            </div>
          </div>

          {/* Preview Area */}
          <div className="flex-1 overflow-y-auto p-8 bg-zinc-100/60 dark:bg-zinc-900/60">
            {selectedTemplate ? (
              <div className="max-w-2xl mx-auto bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-lg rounded-xl p-10 min-h-[600px] prose dark:prose-invert prose-indigo text-zinc-800 dark:text-zinc-200">
                <div className="flex items-center justify-between mb-8 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">Preview Mode</span>
                  <span className="text-[10px] text-zinc-500 italic">Data merged from current record</span>
                </div>
                <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(mergedPreviewHtml) }} />
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-12">
                <div className="p-6 bg-white dark:bg-zinc-950 rounded-full shadow-inner border border-zinc-200/70 dark:border-zinc-800 mb-4">
                  <Eye className="w-12 h-12 text-zinc-300 dark:text-zinc-700" />
                </div>
                <h4 className="text-base font-bold text-zinc-900 dark:text-white mb-2">Select a template to preview</h4>
                <p className="text-xs text-zinc-500 max-w-xs">
                  Choose a template from the list on the left to see how it will look with your data.
                </p>
              </div>
            )}
          </div>
        </div>

        <AuroraModalFooter>
          <button 
            type="button"
            onClick={onClose}
            disabled={generating}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={!selectedTemplate || generating}
            className={AURORA_MODAL_PRIMARY_BTN}
          >
            {generating ? (
              <>
                <AuroraSpinner className="w-3.5 h-3.5" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Generate & Save
              </>
            )}
          </button>
        </AuroraModalFooter>
    </AuroraModal>
  );
};
