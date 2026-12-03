import { useState } from 'react';
import { Search, Sparkles } from 'lucide-react';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';

interface MetadataSettingsProps {
  tenant: any;
  onUpdate: (updates: any) => Promise<void>;
}

export const MetadataSettings = ({ tenant, onUpdate }: MetadataSettingsProps) => {
  const [metadata, setMetadata] = useState({
    siteTitle: tenant?.metadata?.siteTitle || 'Aurora Workspace',
    metaDescription:
      tenant?.metadata?.metaDescription ||
      'The unified platform for human and agent collaboration.',
    socialImage: tenant?.metadata?.socialImage || '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdate({
      metadata: {
        ...tenant?.metadata,
        siteTitle: metadata.siteTitle,
        metaDescription: metadata.metaDescription,
        socialImage: metadata.socialImage,
      },
    });
  };

  return (
    <form id="org-settings-form" onSubmit={handleSubmit} className="w-full space-y-5">
      <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-6')}>
        <ConfigureCardHeader
          icon={<Search size={15} />}
          tone="violet"
          title="SEO & Social Sharing Preview"
          description="Control search engine index titles, meta descriptions, and social media card previews."
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Site Title
              </label>
              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
                />
                <input
                  type="text"
                  placeholder="e.g. Acme Corp Portal"
                  value={metadata.siteTitle}
                  onChange={(e) => setMetadata((prev) => ({ ...prev, siteTitle: e.target.value }))}
                  className={cn(CONFIGURE_INPUT, 'pl-9')}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Meta Description
              </label>
              <textarea
                className={cn(CONFIGURE_INPUT, 'h-auto min-h-[104px] py-2.5 resize-y leading-relaxed')}
                placeholder="A brief description of your organization..."
                value={metadata.metaDescription}
                onChange={(e) =>
                  setMetadata((prev) => ({ ...prev, metaDescription: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Social Share Card Preview
            </label>
            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800">
              <div className="aspect-video rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 overflow-hidden flex flex-col">
                <div className="flex-1 bg-indigo-50/70 dark:bg-indigo-500/10 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center">
                  <div className="w-10 h-10 rounded-lg bg-white dark:bg-zinc-900 border border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                    <Sparkles size={18} />
                  </div>
                </div>
                <div className="p-4 space-y-1">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                    {metadata.siteTitle}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                    {metadata.metaDescription}
                  </p>
                  <p className="text-[11px] text-zinc-400 dark:text-zinc-500 font-mono pt-0.5">
                    aurora.app/portal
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
