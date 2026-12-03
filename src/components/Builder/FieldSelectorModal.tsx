import React, { useState, useMemo } from 'react';
import { 
  Search, 
  Users,
  Type, 
  Hash, 
  Calendar, 
  CalendarClock,
  CheckSquare, 
  Database, 
  AlignLeft,
  DollarSign,
  Clock,
  ListFilter,
  Radio,
  ToggleRight,
  Sliders,
  Star,
  Palette,
  Tag,
  Box,
  Layout,
  Layers,
  Zap,
  Sparkles,
  MousePointer2,
  FileText,
  Calculator,
  ChevronRight,
  X
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { Field } from '../ModuleEditor';
import { FieldType } from '../../types/platform';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../UI/AuroraModal';

interface FieldSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (fieldId: string) => void;
  onSelectMultiple?: (fieldIds: string[]) => void;
  fields: Field[];
  tabs?: any[];
  title?: string;
  selectedFieldId?: string;
  excludeFieldIds?: string[];
  multi?: boolean;
}

const getFieldIcon = (type: FieldType) => {
  switch (type) {
    case 'text': return Type;
    case 'number': return Hash;
    case 'date': return Calendar;
    case 'booking':
    case 'booking_slot': return CalendarClock;
    case 'checkbox': return CheckSquare;
    case 'lookup':
    case 'party': return Database;
    case 'user': return Users;
    case 'longText':
    case 'textarea': return AlignLeft;
    case 'currency': return DollarSign;
    case 'time': return Clock;
    case 'select': return ListFilter;
    case 'radio': return Radio;
    case 'toggle': return ToggleRight;
    case 'slider': return Sliders;
    case 'rating': return Star;
    case 'colorpicker': return Palette;
    case 'tag': return Tag;
    case 'card': return Box;
    case 'accordion': return Layout;
    case 'group':
    case 'fieldGroup':
    case 'repeatableGroup': return Layers;
    case 'connector': return Zap;
    case 'automation': return Sparkles;
    case 'button': return MousePointer2;
    case 'file': return FileText;
    case 'calculation': return Calculator;
    default: return Type;
  }
};

export const FieldSelectorModal = ({
  isOpen,
  onClose,
  onSelect,
  onSelectMultiple,
  fields,
  tabs = [],
  title = "Select Field",
  selectedFieldId,
  excludeFieldIds = [],
  multi = false
}: FieldSelectorModalProps) => {
  const [search, setSearch] = useState('');
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([]);

  // Reset multi-selection when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setMultiSelectedIds([]);
    }
  }, [isOpen]);

  const filteredFields = useMemo(() => {
    return fields.filter(f => {
      if (excludeFieldIds.includes(f.id)) return false;
      if (!f.label && !f.id) return false;
      
      const searchLower = search.toLowerCase();
      return (
        (f.label || '').toLowerCase().includes(searchLower) ||
        f.id.toLowerCase().includes(searchLower) ||
        f.type.toLowerCase().includes(searchLower)
      );
    });
  }, [fields, search, excludeFieldIds]);

  const groupedFields = useMemo(() => {
    // 1. Sort all fields by rowIndex and then startCol
    const sorted = [...filteredFields].sort((a, b) => {
      const rowA = a.rowIndex ?? 0;
      const rowB = b.rowIndex ?? 0;
      if (rowA !== rowB) return rowA - rowB;
      return (a.startCol ?? 0) - (b.startCol ?? 0);
    });

    // 2. Group by tabId
    const groups: Record<string, Field[]> = {};
    
    // Ensure all tabs exist in groups even if empty
    tabs.forEach(t => { groups[t.id] = []; });
    if (!groups['default-tab']) groups['default-tab'] = [];

    sorted.forEach(f => {
      const tid = f.tabId || 'default-tab';
      if (!groups[tid]) groups[tid] = [];
      groups[tid].push(f);
    });

    return groups;
  }, [filteredFields, tabs]);

  const hasResults = Object.values(groupedFields).some(g => g.length > 0);

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-2xl max-h-[82vh]"
    >
      <AuroraModalHeader
        title={title}
        subtitle="Select a target for data mapping"
        icon={<Database size={18} />}
        tone="indigo"
        onClose={onClose}
      />

            {/* Search */}
            <div className="px-8 py-4 border-b border-zinc-100 dark:border-zinc-900/50">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                <input 
                  autoFocus
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search fields by name, ID or type..."
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl pl-11 pr-10 py-3 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all shadow-sm"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Field List */}
            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
              <div className="space-y-6">
                {!hasResults ? (
                  <div className="py-12 text-center space-y-3">
                    <div className="w-12 h-12 bg-zinc-100 dark:bg-zinc-900 rounded-2xl flex items-center justify-center mx-auto text-zinc-400">
                      <Search size={20} />
                    </div>
                    <p className="text-sm font-medium text-zinc-500">No matching fields found</p>
                  </div>
                ) : (
                  [...tabs, { id: 'default-tab', label: 'General' }].filter((t, i, arr) => arr.findIndex(x => x.id === t.id) === i).map(tab => {
                    const tabFields = groupedFields[tab.id] || [];
                    if (tabFields.length === 0) return null;

                    return (
                      <div key={tab.id} className="space-y-2">
                        <div className="flex items-center gap-3 px-4">
                          <div className="h-px flex-1 bg-zinc-100 dark:bg-zinc-900" />
                          <span className="text-[10px] font-black text-zinc-400 uppercase tracking-[0.2em]">{tab.label}</span>
                          <div className="h-px flex-1 bg-zinc-100 dark:bg-zinc-900" />
                        </div>
                        
                        <div className="grid grid-cols-1 gap-2">
                          {tabFields.map(f => {
                            const Icon = getFieldIcon(f.type);
                            const isSelected = multi 
                              ? multiSelectedIds.includes(f.id)
                              : f.id === selectedFieldId;
                            
                            return (
                              <button
                                key={f.id}
                                onClick={() => {
                                  if (multi) {
                                    setMultiSelectedIds(prev => 
                                      prev.includes(f.id) 
                                        ? prev.filter(id => id !== f.id) 
                                        : [...prev, f.id]
                                    );
                                  } else {
                                    onSelect(f.id);
                                    onClose();
                                  }
                                }}
                                className={cn(
                                  "flex items-center gap-4 p-4 rounded-2xl border-2 transition-all text-left group",
                                  isSelected 
                                    ? "bg-indigo-500/10 border-indigo-500 shadow-lg shadow-indigo-500/10" 
                                    : "bg-transparent border-transparent hover:bg-zinc-50 dark:hover:bg-zinc-900 hover:border-zinc-200 dark:hover:border-zinc-800"
                                )}
                              >
                                <div className={cn(
                                  "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
                                  isSelected 
                                    ? "bg-indigo-500 text-white" 
                                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400 group-hover:text-indigo-500 group-hover:bg-indigo-500/10"
                                )}>
                                  <Icon size={18} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className={cn(
                                      "text-sm font-bold truncate",
                                      isSelected ? "text-indigo-600 dark:text-indigo-400" : "text-zinc-900 dark:text-white"
                                    )}>
                                      {f.label || 'Untitled Field'}
                                    </span>
                                    {f.required && (
                                      <span className="text-[10px] font-black text-rose-500 uppercase tracking-tighter">Required</span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <span className="text-[10px] font-mono text-zinc-500 truncate">{f.id}</span>
                                    <span className="w-1 h-1 bg-zinc-300 dark:bg-zinc-700 rounded-full" />
                                    <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">{f.type}</span>
                                  </div>
                                </div>
                                <div className="text-zinc-300 group-hover:text-indigo-500 transition-colors">
                                   <ChevronRight size={18} />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Footer */}
            <AuroraModalFooter
              left={
                <p className="text-[11px] font-medium text-zinc-500">
                  {multi && multiSelectedIds.length > 0
                    ? `${multiSelectedIds.length} fields selected`
                    : `Showing ${filteredFields.length} of ${fields.length} available fields`}
                </p>
              }
            >
              <button
                type="button"
                onClick={onClose}
                className={AURORA_MODAL_CANCEL_BTN}
              >
                {multi ? 'Cancel' : 'Close'}
              </button>
              {multi && (
                <button
                  type="button"
                  disabled={multiSelectedIds.length === 0}
                  onClick={() => {
                    if (onSelectMultiple) onSelectMultiple(multiSelectedIds);
                    onClose();
                  }}
                  className={AURORA_MODAL_PRIMARY_BTN}
                >
                  Add {multiSelectedIds.length > 0 ? multiSelectedIds.length : ''} Fields
                </button>
              )}
            </AuroraModalFooter>
    </AuroraModal>
  );
};
