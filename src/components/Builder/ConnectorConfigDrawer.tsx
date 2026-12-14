import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShieldCheck, Save } from 'lucide-react';
import { AuroraSpinner } from '../UI/Primitives';

interface ConnectorConfigDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  connector: any;
  onSave: (secrets: any) => Promise<void>;
}

export const ConnectorConfigDrawer: React.FC<ConnectorConfigDrawerProps> = ({
  isOpen,
  onClose,
  connector,
  onSave,
}) => {
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  if (!connector) return null;

  const explicitConfig = connector.ioSchema?.config || connector.connector?.ioSchema?.config;
  const configFields =
    Array.isArray(explicitConfig) && explicitConfig.length > 0
      ? explicitConfig
      : (connector.ioSchema?.inputs || []).filter(
          (i: any) =>
            i.name.toLowerCase().includes('key') ||
            i.name.toLowerCase().includes('token') ||
            i.name.toLowerCase().includes('secret')
        );

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(secrets);
      onClose();
    } catch (err) {
      console.error('Save failed:', err);
    } finally {
      setIsSaving(false);
    }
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
            className="fixed inset-0 z-[110] bg-zinc-950/30 backdrop-blur-xs"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-md z-[120] bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 shadow-xl flex flex-col"
          >
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Configure Credentials
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{connector.name}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 px-6 py-5 space-y-5 overflow-y-auto custom-scrollbar">
              <div className="p-3.5 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 rounded-xl flex gap-3">
                <ShieldCheck size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <p className="text-xs text-indigo-700 dark:text-indigo-300 leading-relaxed">
                  Enter your API credentials to activate this connector. Credentials are encrypted with AES-256-GCM and never exposed to browsers.
                </p>
              </div>

              <div className="space-y-4">
                {configFields.length > 0 ? (
                  configFields.map((field: any) => (
                    <div key={field.name} className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                        {field.label || field.name}
                      </label>
                      <input
                        type={field.type === 'text' ? 'text' : 'password'}
                        placeholder={field.description || field.placeholder || `Enter ${field.label || field.name}`}
                        value={secrets[field.name] || ''}
                        onChange={(e) => setSecrets((prev) => ({ ...prev, [field.name]: e.target.value }))}
                        className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-white"
                      />
                    </div>
                  ))
                ) : (
                  <div className="text-center py-10 space-y-1.5">
                    <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      No credentials required
                    </p>
                    <p className="text-xs text-zinc-400">
                      You can proceed directly to adding this connector to your module.
                    </p>
                  </div>
                )}
              </div>
            </div>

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
                onClick={handleSave}
                disabled={isSaving}
                className="h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? <AuroraSpinner size={14} /> : <Save size={14} />}
                <span>Save Credentials</span>
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
