import React, { useState, useRef } from 'react';
import { X, UploadCloud, FileCode, CheckCircle2, Bot } from 'lucide-react';
import { AgentBlueprint } from '../../types/agent';
import { AuroraModal } from '../UI/AuroraModal';
import { toast } from 'sonner';

export interface ImportAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (blueprint: AgentBlueprint) => void;
}

export const ImportAgentModal: React.FC<ImportAgentModalProps> = ({
  isOpen,
  onClose,
  onImport
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsedAgent, setParsedAgent] = useState<AgentBlueprint | null>(null);
  const [fileName, setFileName] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        const parsed = JSON.parse(text);
        if (!parsed.name || !parsed.systemInstructions) {
          toast.error('Invalid agent blueprint format. Missing name or instructions.');
          return;
        }
        setParsedAgent({
          ...parsed,
          id: `agent_imp_${Date.now()}`
        });
        toast.success(`Loaded blueprint for "${parsed.name}"`);
      } catch (err: any) {
        toast.error('Failed to parse JSON file');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (!parsedAgent) return;
    onImport(parsedAgent);
    toast.success(`Agent "${parsedAgent.name}" imported into studio!`);
    onClose();
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[88vh]"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/20">
            <FileCode size={18} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
              Import Agent Blueprint
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Restore or import portable agent JSON bundle
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 space-y-5 overflow-y-auto">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept=".json"
          className="hidden"
        />

        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 hover:border-indigo-500 dark:hover:border-indigo-400 rounded-xl p-6 text-center cursor-pointer transition-colors bg-zinc-50 dark:bg-zinc-800/40"
        >
          <UploadCloud size={24} className="mx-auto text-indigo-600 dark:text-indigo-400 mb-2" />
          <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 block">
            {fileName || 'Click to select Agent JSON file'}
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 block">
            Supports export bundles from Aurora Agent Studio
          </span>
        </div>

        {parsedAgent && (
          <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 space-y-1">
            <div className="flex items-center gap-2">
              <Bot size={16} className="text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs font-semibold text-zinc-900 dark:text-white">{parsedAgent.name}</span>
              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                ({parsedAgent.modelConfig?.model})
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{parsedAgent.roleTitle}</p>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
        <button
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          onClick={handleConfirmImport}
          disabled={!parsedAgent}
          className="px-4 py-2 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 size={14} />
          <span>Import to Studio</span>
        </button>
      </div>
    </AuroraModal>
  );
};
