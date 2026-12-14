import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Zap, ArrowRight, Save, Wand2, Info } from 'lucide-react';
import { cn } from '../../lib/utils';

interface ConnectorMappingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  connector: any;
  layout: any[];
  mappings: Record<string, string>;
  onMappingChange: (mappings: Record<string, string>) => void;
  onSave: () => void;
}

export const ConnectorMappingDrawer: React.FC<ConnectorMappingDrawerProps> = ({
  isOpen,
  onClose,
  connector,
  layout,
  mappings,
  onMappingChange,
  onSave,
}) => {
  if (!connector) return null;

  const outputs = connector.ioSchema?.outputs || connector.connector?.ioSchema?.outputs || [];
  const fields = layout.filter((f) => f.type !== 'connector');

  const handleAutoMap = () => {
    const newMappings = { ...mappings };
    outputs.forEach((output: any) => {
      if (newMappings[output.name]) return;
      const match = fields.find(
        (f) =>
          f.id === output.name ||
          f.name?.toLowerCase() === output.name.toLowerCase() ||
          f.label?.toLowerCase() === (output.label || output.name).toLowerCase()
      );
      if (match) {
        newMappings[output.name] = match.id;
      }
    });
    onMappingChange(newMappings);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[200] bg-zinc-950/30 backdrop-blur-xs"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-xl z-[210] bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 shadow-xl flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 rounded-lg flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Zap size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Data Mapping</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{connector.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-5 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <Info size={14} className="text-indigo-500 shrink-0" />
                  <span>Map connector output fields to fields in your module.</span>
                </div>
                <button
                  type="button"
                  onClick={handleAutoMap}
                  className="inline-flex items-center gap-1.5 px-3 h-8 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <Wand2 size={12} />
                  <span>Auto-Map</span>
                </button>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-6 px-3 py-1.5 text-[11px] font-medium text-zinc-500 border-b border-zinc-100 dark:border-zinc-800">
                  <div>Connector Output</div>
                  <div>Module Field</div>
                </div>

                <div className="space-y-2">
                  {outputs.map((output: any) => {
                    const isDuplicate =
                      Boolean(mappings[output.name]) &&
                      Object.values(mappings).filter((v) => v === mappings[output.name]).length > 1;
                    return (
                      <div
                        key={output.name}
                        className="grid grid-cols-2 gap-6 px-3 py-2.5 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800 rounded-xl items-center"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                            {output.label || output.name}
                          </p>
                          <p className="text-[11px] text-zinc-500 font-mono truncate">{output.name}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <ArrowRight
                            size={13}
                            className={cn(
                              'shrink-0',
                              isDuplicate ? 'text-amber-500' : 'text-zinc-400'
                            )}
                          />
                          <select
                            value={mappings[output.name] || ''}
                            onChange={(e) =>
                              onMappingChange({ ...mappings, [output.name]: e.target.value })
                            }
                            className={cn(
                              'flex-1 h-8 bg-white dark:bg-zinc-900 border rounded-lg px-2.5 text-xs focus:outline-none focus:border-indigo-500 transition-colors',
                              isDuplicate
                                ? 'border-amber-400 text-amber-700 dark:text-amber-300'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100'
                            )}
                          >
                            <option value="">Unmapped</option>
                            {fields.map((f) => {
                              const isUsedElsewhere = Object.entries(mappings).some(
                                ([key, val]) => key !== output.name && val === f.id
                              );
                              return (
                                <option key={f.id} value={f.id}>
                                  {f.label || f.name} {isUsedElsewhere ? '(Already Mapped)' : ''}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onSave}
                className="h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save size={14} />
                <span>Save Mapping</span>
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
