import { useState } from 'react';
import { Building2, Globe, Mail, Zap } from 'lucide-react';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';

interface GeneralSettingsProps {
  tenant: any;
  onUpdate: (updates: any) => Promise<void>;
}

const INDUSTRY_OPTIONS = [
  'Technology',
  'Finance',
  'Manufacturing',
  'Healthcare',
  'Education',
  'Retail',
];

export const GeneralSettings = ({ tenant, onUpdate }: GeneralSettingsProps) => {
  const [formData, setFormData] = useState({
    name: tenant?.name || '',
    subdomain: tenant?.subdomain || '',
    industry: tenant?.metadata?.industry || 'Technology',
    website: tenant?.metadata?.website || '',
    contactEmail: tenant?.metadata?.contactEmail || '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdate({
      name: formData.name,
      subdomain: formData.subdomain,
      metadata: {
        ...tenant?.metadata,
        industry: formData.industry,
        website: formData.website,
        contactEmail: formData.contactEmail,
      },
    });
  };

  return (
    <form id="org-settings-form" onSubmit={handleSubmit} className="w-full space-y-5">
      <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-6')}>
        <ConfigureCardHeader
          icon={<Building2 size={15} />}
          tone="indigo"
          title="Organization Profile & Identity"
          description="Configure company name, primary industry domain, and contact email."
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Organization Name
              </label>
              <div className="relative">
                <Building2
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
                />
                <input
                  type="text"
                  placeholder="e.g. Acme Corp"
                  value={formData.name}
                  onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                  required
                  className={cn(CONFIGURE_INPUT, 'pl-9')}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Workspace URL
              </label>
              <div className="flex items-stretch">
                <div className="flex items-center px-3 rounded-l-lg border border-r-0 border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                  https://
                </div>
                <input
                  className="flex-1 min-w-0 h-9 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 focus:z-10 transition-colors"
                  placeholder="subdomain"
                  value={formData.subdomain}
                  onChange={(e) => setFormData((prev) => ({ ...prev, subdomain: e.target.value }))}
                  required
                />
                <div className="flex items-center px-3 rounded-r-lg border border-l-0 border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                  .aurora.app
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Primary Industry
              </label>
              <div className="relative">
                <Building2
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
                />
                <select
                  value={formData.industry}
                  onChange={(e) => setFormData((prev) => ({ ...prev, industry: e.target.value }))}
                  className={cn(CONFIGURE_SELECT, 'pl-9')}
                >
                  {INDUSTRY_OPTIONS.map((industry) => (
                    <option key={industry} value={industry}>
                      {industry}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Public Website
              </label>
              <div className="relative">
                <Globe
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
                />
                <input
                  type="text"
                  placeholder="https://acme.corp"
                  value={formData.website}
                  onChange={(e) => setFormData((prev) => ({ ...prev, website: e.target.value }))}
                  className={cn(CONFIGURE_INPUT, 'pl-9')}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Administrative Email
              </label>
              <div className="relative">
                <Mail
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
                />
                <input
                  type="email"
                  placeholder="admin@acme.corp"
                  value={formData.contactEmail}
                  onChange={(e) => setFormData((prev) => ({ ...prev, contactEmail: e.target.value }))}
                  className={cn(CONFIGURE_INPUT, 'pl-9')}
                />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-100/80 dark:bg-indigo-500/20 border border-indigo-200/70 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Zap size={14} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                    Identity & Access
                  </h4>
                  <p className="mt-1 text-xs text-indigo-800/80 dark:text-indigo-300/80 leading-relaxed">
                    Updating your subdomain will redirect all existing workspace URLs.
                    Ensure your team is notified before making this change.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
