import React, { useState, useMemo } from 'react';
import { Pin, XCircle, Globe, Share2, Check, Search } from 'lucide-react';
import { SystemMapEntityNode } from './types';

interface AddExternalNodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  internalNodes: SystemMapEntityNode[];
  onSave: (payload: {
    label: string;
    subtitle: string;
    description: string;
    zone: 'external_in' | 'external_out';
    linkedNodeIds: string[];
    linkLabel: string;
  }) => Promise<void>;
}

export const AddExternalNodeModal: React.FC<AddExternalNodeModalProps> = ({
  isOpen,
  onClose,
  internalNodes,
  onSave,
}) => {
  const [label, setLabel] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [zone, setZone] = useState<'external_in' | 'external_out'>('external_out');
  const [linkLabel, setLinkLabel] = useState('exchanges data with');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredInternal = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return internalNodes
      .filter((n) => !n.isStack)
      .filter((n) => !q || n.label.toLowerCase().includes(q) || (n.badge || '').toLowerCase().includes(q));
  }, [internalNodes, filter]);

  if (!isOpen) return null;

  const toggleLink = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    setSaving(true);
    try {
      await onSave({
        label: label.trim(),
        subtitle: subtitle.trim() || (zone === 'external_in' ? 'External Input System' : 'External System'),
        description: description.trim(),
        zone,
        linkedNodeIds: Array.from(selectedIds),
        linkLabel: linkLabel.trim() || 'connects with',
      });
      setLabel('');
      setSubtitle('');
      setDescription('');
      setSelectedIds(new Set());
      setFilter('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Pin size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                Pin External System
              </h3>
              <p className="text-[11px] text-zinc-500">
                Document an external app or manual process outside Aurora
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-600 cursor-pointer"
          >
            <XCircle size={18} />
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto pr-1 flex-1">
          {/* Zone selector */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setZone('external_in')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                zone === 'external_in'
                  ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-500 ring-1 ring-sky-500'
                  : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-white">
                <Globe size={13} className="text-sky-500" />
                Inbound (Feeds Aurora)
              </div>
              <p className="text-[10px] text-zinc-500 mt-0.5">
                Left zone — sends files, leads, or data into Aurora
              </p>
            </button>
            <button
              type="button"
              onClick={() => setZone('external_out')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                zone === 'external_out'
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-500 ring-1 ring-emerald-500'
                  : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-white">
                <Share2 size={13} className="text-emerald-500" />
                Outbound (External Service)
              </div>
              <p className="text-[10px] text-zinc-500 mt-0.5">
                Right zone — receives exports, billing, or syncs from Aurora
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                System Name *
              </label>
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Legacy ERP, Print House"
                className="w-full p-2.5 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Short Subtitle
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. Weekly CSV export"
                className="w-full p-2.5 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
              Notes / Plain-English Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context for stakeholders or developers"
              className="w-full p-2.5 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
              Connection Label
            </label>
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="e.g. exports CSV to, sends invoices to"
              className="w-full p-2.5 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white"
            />
          </div>

          {/* Link to internal Aurora nodes */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                Link to Aurora Components ({selectedIds.size} selected)
              </label>
            </div>
            <div className="relative mb-2">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter modules, automations, workflows..."
                className="w-full pl-7 pr-3 py-1.5 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white"
              />
            </div>
            <div className="max-h-36 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {filteredInternal.length === 0 ? (
                <div className="p-3 text-xs text-zinc-400 text-center">No matching components</div>
              ) : (
                filteredInternal.map((n) => {
                  const checked = selectedIds.has(n.id);
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => toggleLink(n.id)}
                      className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/60 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-zinc-300 dark:border-zinc-700'
                          }`}
                        >
                          {checked && <Check size={11} />}
                        </span>
                        <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                          {n.label}
                        </span>
                      </span>
                      <span className="text-[10px] text-zinc-400 shrink-0 ml-2">{n.badge}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-bold rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !label.trim()}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
          >
            {saving ? 'Saving...' : 'Pin to System Map'}
          </button>
        </div>
      </form>
    </div>
  );
};
