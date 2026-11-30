import React from 'react';
import {
  X,
  Sparkles,
  Mail,
  FileText,
  Globe,
  MessageSquare,
  ArrowRight
} from 'lucide-react';
import { ContentType } from '../../types/platform';
import { cn } from '../../lib/utils';
import { AuroraModal } from '../UI/AuroraModal';

interface NewContentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectType: (type: ContentType) => void;
}

interface ContentTypeCard {
  type: ContentType;
  label: string;
  badge: string;
  icon: React.ElementType;
  color: string;
  bg: string;
  border: string;
  desc: string;
  highlights: string[];
}

const CONTENT_TYPES: ContentTypeCard[] = [
  {
    type: 'email',
    label: 'Email Message',
    badge: 'HTML & Responsive',
    icon: Mail,
    color: 'text-indigo-600 dark:text-indigo-400',
    bg: 'bg-indigo-50 dark:bg-indigo-500/15',
    border: 'border-indigo-200/70 dark:border-indigo-500/25',
    desc: 'Author responsive HTML emails, onboarding sequences, alerts, and newsletters with interactive CTA buttons.',
    highlights: ['Email frame preview', 'Subject & Preheader', 'CTA buttons & tables']
  },
  {
    type: 'letter',
    label: 'Letter & Document',
    badge: 'Print & PDF Ready',
    icon: FileText,
    color: 'text-sky-600 dark:text-sky-400',
    bg: 'bg-sky-50 dark:bg-sky-500/15',
    border: 'border-sky-200/70 dark:border-sky-500/25',
    desc: 'Design formal printable agreements, NDAs, contracts, invoices, and employment offer letters.',
    highlights: ['A4 / US Letter layout', 'Official letterhead branding', 'Data repeaters & signatures']
  },
  {
    type: 'page',
    label: 'Site & Portal Page',
    badge: 'Web Component',
    icon: Globe,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-500/15',
    border: 'border-emerald-200/70 dark:border-emerald-500/25',
    desc: 'Create reusable portal pages, knowledge base articles, announcement banners, and notice layouts.',
    highlights: ['Browser simulator frame', 'Slug routing & meta', 'Hero & callout blocks']
  },
  {
    type: 'message',
    label: 'SMS & Message',
    badge: 'Mobile Instant',
    icon: MessageSquare,
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-500/15',
    border: 'border-amber-200/70 dark:border-amber-500/25',
    desc: 'Compose high-impact short-form transactional SMS reminders, 2FA codes, and urgent alerts.',
    highlights: ['Smartphone preview', 'Character / segment counter', 'Instant merge variables']
  }
];

export const NewContentModal: React.FC<NewContentModalProps> = ({
  isOpen,
  onClose,
  onSelectType
}) => {
  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[88vh]"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Sparkles size={18} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
              Create Content Item
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Select a content format to launch the template builder
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title="Close modal"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body: 2x2 Format Cards */}
      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {CONTENT_TYPES.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => onSelectType(item.type)}
                className="rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer text-left flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className={cn("w-9 h-9 rounded-xl border flex items-center justify-center shrink-0", item.bg, item.border, item.color)}>
                      <Icon size={18} />
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors flex items-center justify-between">
                    <span>{item.label}</span>
                    <ArrowRight size={14} className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-indigo-600 dark:text-indigo-400" />
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed line-clamp-2">
                    {item.desc}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-1">
                  {item.highlights.map((hl, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="w-1 h-1 rounded-full bg-indigo-500/70 shrink-0" />
                      <span className="truncate">{hl}</span>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="px-6 py-3.5 bg-zinc-50/70 dark:bg-zinc-950/50 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          Tip: You can switch content formats anytime inside the editor.
        </span>
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </AuroraModal>
  );
};
