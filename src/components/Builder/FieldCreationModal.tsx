import React, { useState, useEffect } from 'react';
import { 
  Sparkles,
  Check,
  Type,
  Hash,
  Calendar,
  CheckSquare,
  Layout,
  Info,
  Link,
} from 'lucide-react';
import { clsx } from 'clsx';
import { AuroraSpinner } from '../UI/Primitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../UI/AuroraModal';

interface FieldCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (field: any) => Promise<void>;
  sampleValue: any;
  suggestedName: string;
  sourceField?: {
    name: string;
    label: string;
  };
}

const FIELD_TYPES = [
  { id: 'text', label: 'Short Text', icon: Type, description: 'Best for names, titles, and brief descriptions.' },
  { id: 'number', label: 'Number', icon: Hash, description: 'Best for counts, ages, or any numeric values.' },
  { id: 'date', label: 'Date', icon: Calendar, description: 'Best for birthdays, deadlines, or timestamps.' },
  { id: 'checkbox', label: 'Boolean / Toggle', icon: CheckSquare, description: 'Best for yes/no or true/false values.' },
  { id: 'longText', label: 'Long Text', icon: Layout, description: 'Best for notes, addresses, or detailed descriptions.' },
];

export const FieldCreationModal: React.FC<FieldCreationModalProps> = ({
  isOpen,
  onClose,
  onSave,
  sampleValue,
  suggestedName,
  sourceField
}) => {
  const [name, setName] = useState(suggestedName);
  const [type, setType] = useState('text');
  const [isSaving, setIsSaving] = useState(false);

  // Automatic field type suggestion based on sample value
  useEffect(() => {
    if (isOpen) {
      if (typeof sampleValue === 'number') setType('number');
      else if (typeof sampleValue === 'boolean') setType('checkbox');
      else if (String(sampleValue).match(/^\d{4}-\d{2}-\d{2}/)) setType('date');
      else if (String(sampleValue).length > 100) setType('longText');
      else setType('text');
    }
  }, [isOpen, sampleValue]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave({
        id: name.toLowerCase().replace(/\s+/g, '_'),
        label: name,
        type: type,
        required: false
      });
      onClose();
    } catch (err) {
      console.error("Failed to create field:", err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-4xl max-h-[85vh]"
    >
      <AuroraModalHeader
        title="Create New Field"
        subtitle="Configure field name and data type"
        icon={<Sparkles size={18} />}
        tone="indigo"
        onClose={onClose}
      />

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left: Input & Details */}
                <div className="lg:col-span-7 space-y-6">
                  {/* Field Name */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Field Label</label>
                    <input 
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Street Address"
                      className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all text-zinc-900 dark:text-white"
                    />
                  </div>

                  {/* Suggested Type */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Field Type</label>
                    </div>
                    
                    <div className="grid grid-cols-1 gap-2">
                      {FIELD_TYPES.map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setType(f.id)}
                          className={clsx(
                            "flex items-center gap-4 p-4 rounded-2xl border transition-all text-left group",
                            type === f.id 
                              ? "bg-indigo-500/10 border-indigo-500/50" 
                              : "bg-transparent border-zinc-100 dark:border-zinc-800 hover:border-zinc-200 dark:hover:border-zinc-700"
                          )}
                        >
                          <div className={clsx(
                            "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                            type === f.id ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/20" : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400"
                          )}>
                            <f.icon size={20} />
                          </div>
                          <div className="flex-1">
                            <p className={clsx(
                              "text-sm font-bold transition-colors",
                              type === f.id ? "text-zinc-900 dark:text-white" : "text-zinc-600 dark:text-zinc-400"
                            )}>{f.label}</p>
                            <p className="text-[10px] text-zinc-500 mt-0.5">{f.description}</p>
                          </div>
                          {type === f.id && (
                            <div className="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center text-white">
                              <Check size={14} />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right: Context & Preview */}
                <div className="lg:col-span-5 space-y-8">
                  <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-2xl space-y-4">
                    <div className="flex items-center gap-2">
                      <Info size={14} className="text-indigo-500" />
                      <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Connector Source</h3>
                    </div>
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-zinc-500">Source Field</p>
                      <div className="flex items-center gap-3 p-3 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                          <Link size={15} />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-zinc-900 dark:text-white">{sourceField?.label || sourceField?.name || 'Source Output'}</p>
                          <p className="text-[11px] font-mono text-zinc-500">{sourceField?.name}</p>
                        </div>
                      </div>
                      
                      <p className="text-xs font-medium text-zinc-500 mt-3">Sample Value</p>
                      <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl">
                        <code className="text-xs font-mono text-indigo-600 dark:text-indigo-400 break-all">
                          {JSON.stringify(sampleValue)}
                        </code>
                      </div>
                      <p className="text-xs text-zinc-500 leading-relaxed">
                        Suggested field type is pre-selected based on the sample value format.
                      </p>
                    </div>
                  </div>

                  <div className="p-6 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl text-center space-y-2">
                    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Field Preview</p>
                    <div className="flex flex-col items-center gap-3 pt-2">
                      <div className="w-12 h-12 bg-indigo-500/10 rounded-2xl flex items-center justify-center text-indigo-600 border border-indigo-500/20">
                         {(() => {
                           const Icon = FIELD_TYPES.find(f => f.id === type)?.icon;
                           return Icon ? <Icon size={24} /> : null;
                         })()}
                      </div>
                      <span className="text-sm font-bold text-zinc-900 dark:text-white">{name || 'Unnamed Field'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <AuroraModalFooter>
              <button
                type="button"
                onClick={onClose}
                className={AURORA_MODAL_CANCEL_BTN}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving || !name}
                className={AURORA_MODAL_PRIMARY_BTN}
              >
                {isSaving ? <AuroraSpinner size={14} /> : <Sparkles size={14} />}
                <span>Create & Map Field</span>
              </button>
            </AuroraModalFooter>
    </AuroraModal>
  );
};
