import React from 'react';
import {
  X,
  Sparkles,
  Mail,
  FileText,
  Globe,
  MessageSquare,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { ContentType, DocumentTemplate } from '../../types/platform';
import { createBlock } from '../ContentBuilder/contentCompiler';
import { cn } from '../../lib/utils';
import { AuroraModal } from '../UI/AuroraModal';

export interface ContentStarterBlueprint {
  id: string;
  label: string;
  type: ContentType;
  description: string;
  build: () => Partial<DocumentTemplate>;
}

const STARTER_BLUEPRINTS: ContentStarterBlueprint[] = [
  {
    id: 'starter_nda',
    label: 'Mutual NDA',
    type: 'letter',
    description: 'Confidentiality agreement with letterhead and dual signatures',
    build: () => ({
      name: 'Mutual Non-Disclosure Agreement',
      type: 'letter',
      description: 'Standard mutual confidentiality agreement for partners and contractors.',
      fontFamily: 'Merriweather',
      metadata: { paperSize: 'A4', orientation: 'portrait', showLetterhead: true },
      blocks: [
        createBlock('letterhead', { companyName: '{{tenant_name}}', subtitle: 'Legal & Compliance' }),
        createBlock('heading', { text: 'MUTUAL NON-DISCLOSURE AGREEMENT', level: 'h2' }, { align: 'center' }),
        createBlock('text', {
          html: '<p>This Agreement is entered into on <strong>{{today_date}}</strong> between <strong>{{tenant_name}}</strong> and <strong>{{recipient_name}}</strong> ({{recipient_organization}}).</p><p>Each party agrees to hold confidential information in strict confidence for a period of two (2) years.</p>',
        }),
        createBlock('signature_block'),
      ],
    }),
  },
  {
    id: 'starter_invoice',
    label: 'Client Invoice',
    type: 'letter',
    description: 'Printable invoice with repeating line-item table and totals',
    build: () => ({
      name: 'Standard Client Invoice',
      type: 'letter',
      description: 'Itemized invoice template with dynamic line items.',
      fontFamily: 'Inter',
      metadata: { paperSize: 'A4', orientation: 'portrait', showLetterhead: true },
      blocks: [
        createBlock('letterhead', { companyName: '{{tenant_name}}', subtitle: 'Tax Invoice' }),
        createBlock('grid_2col', {
          col1Title: 'Bill To',
          col1Content: '{{recipient_name}}\n{{recipient_organization}}\n{{recipient_address}}',
          col2Title: 'Invoice Details',
          col2Content: 'Invoice #: {{record_id}}\nDate: {{today_date}}\nTotal Due: {{deal.amount | currency:\'USD\'}}',
        }),
        createBlock('table_repeater'),
        createBlock('callout', {
          title: 'Payment Terms',
          message: 'Payment is due within 14 days of invoice date. Please quote reference {{record_id}}.',
        }),
      ],
    }),
  },
  {
    id: 'starter_welcome_email',
    label: 'Welcome Onboarding Email',
    type: 'email',
    description: 'Responsive welcome email with hero banner and portal button',
    build: () => ({
      name: 'Client Welcome Onboarding',
      type: 'email',
      description: 'Automated onboarding email for new customers.',
      fontFamily: 'Inter',
      metadata: {
        subject: 'Welcome to {{tenant_name}}, {{first_name}}!',
        preheader: 'Your account is active — here is how to get started.',
      },
      blocks: [
        createBlock('hero_banner', {
          title: 'Welcome to {{tenant_name}}',
          subtitle: 'Your workspace is ready to use.',
          buttonText: 'Open Portal →',
          buttonUrl: '{{portal_url}}',
        }),
        createBlock('text', {
          html: '<p>Hi <strong>{{first_name}}</strong>,</p><p>Your account is now active. Use the button below to sign in and explore your workspace.</p>',
        }),
        createBlock('button', { text: 'Get Started →', url: '{{portal_url}}' }),
      ],
    }),
  },
  {
    id: 'starter_sms_reminder',
    label: 'Appointment Reminder SMS',
    type: 'message',
    description: 'Concise 1-segment SMS confirmation reminder',
    build: () => ({
      name: 'Appointment Reminder SMS',
      type: 'message',
      description: 'Short transactional SMS reminder.',
      metadata: { channel: 'sms', maxChars: 160 },
      blocks: [
        createBlock('text', {
          html: 'Hi {{first_name}}, reminder of your appointment with {{tenant_name}} (Ref #{{record_id}}). Reply YES to confirm.',
        }),
      ],
    }),
  },
];

interface NewContentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectType: (type: ContentType, starter?: Partial<DocumentTemplate>) => void;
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
    label: 'Email',
    badge: 'HTML & Responsive',
    icon: Mail,
    color: 'text-indigo-600 dark:text-indigo-400',
    bg: 'bg-indigo-50 dark:bg-indigo-500/15',
    border: 'border-indigo-200/70 dark:border-indigo-500/25',
    desc: 'Responsive HTML emails, onboarding messages, alerts, and newsletters.',
    highlights: ['Desktop & mobile preview', 'Subject & preheader', 'Buttons & 2-column layouts'],
  },
  {
    type: 'letter',
    label: 'Letter & PDF',
    badge: 'Print & PDF Ready',
    icon: FileText,
    color: 'text-sky-600 dark:text-sky-400',
    bg: 'bg-sky-50 dark:bg-sky-500/15',
    border: 'border-sky-200/70 dark:border-sky-500/25',
    desc: 'Printable agreements, NDAs, contracts, invoices, and offer letters.',
    highlights: ['A4 / US Letter layout', 'Brand letterhead & page breaks', 'Line-item tables & signatures'],
  },
  {
    type: 'page',
    label: 'Portal Page',
    badge: 'Web Layout',
    icon: Globe,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-500/15',
    border: 'border-emerald-200/70 dark:border-emerald-500/25',
    desc: 'Reusable portal pages, announcements, FAQs, and policy notices.',
    highlights: ['Responsive device frames', 'Custom URL slug & SEO title', 'Hero & callout blocks'],
  },
  {
    type: 'message',
    label: 'SMS & Message',
    badge: 'Instant Alert',
    icon: MessageSquare,
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-500/15',
    border: 'border-amber-200/70 dark:border-amber-500/25',
    desc: 'Short transactional SMS reminders, push notifications, and in-app banners.',
    highlights: ['Character & segment counter', 'SMS, Push & Banner channels', 'Dynamic merge fields'],
  },
];

export const NewContentModal: React.FC<NewContentModalProps> = ({
  isOpen,
  onClose,
  onSelectType,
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
              New Template
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Choose a format or start from a ready-made blueprint
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title="Close modal"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {CONTENT_TYPES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => onSelectType(item.type)}
                className="rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-xs transition-all cursor-pointer text-left flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className={cn(
                        'w-9 h-9 rounded-xl border flex items-center justify-center shrink-0',
                        item.bg,
                        item.border,
                        item.color
                      )}
                    >
                      <Icon size={18} />
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors flex items-center justify-between">
                    <span>{item.label}</span>
                    <ArrowRight
                      size={14}
                      className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-indigo-600 dark:text-indigo-400"
                    />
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

        {/* Starter Blueprints */}
        <div className="space-y-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            <Layers size={13} className="text-indigo-600 dark:text-indigo-400" />
            <span>Quick-Start Blueprints</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {STARTER_BLUEPRINTS.map((bp) => (
              <button
                key={bp.id}
                type="button"
                onClick={() => onSelectType(bp.type, bp.build())}
                className="p-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 text-left transition-colors cursor-pointer group flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                    {bp.label}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {bp.description}
                  </p>
                </div>
                <ArrowRight size={13} className="text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-6 py-3.5 bg-zinc-50/70 dark:bg-zinc-950/50 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          You can switch formats anytime inside Content Studio.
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
