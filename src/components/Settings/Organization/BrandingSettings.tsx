import { useRef } from 'react';
import { Image as ImageIcon, Palette, Sparkles, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';

interface BrandingSettingsProps {
  tenant: any;
  branding: any;
  setBranding: React.Dispatch<React.SetStateAction<any>>;
}

export const BrandingSettings = ({ tenant, branding, setBranding }: BrandingSettingsProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error('Logo file size exceeds 2MB limit');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setBranding((prev: any) => ({ ...prev, logoUrl: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const removeLogo = () => {
    setBranding((prev: any) => ({ ...prev, logoUrl: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="w-full space-y-5">
      {/* Visual Identity Section */}
      <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-6')}>
        <ConfigureCardHeader
          icon={<Palette size={15} />}
          tone="indigo"
          title="Visual Identity & Brand Colors"
          description="Upload your organization logo and define primary brand and accent colors."
        />

        {/* Brand Usage Toggle */}
        <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-zinc-900 dark:text-white">
              Use Organization Branding
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
              When enabled, the workspace will use {tenant?.name || 'your organization'}'s name and logo instead of defaults.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(branding.useTenantBranding)}
            onClick={() =>
              setBranding((prev: any) => ({ ...prev, useTenantBranding: !prev.useTenantBranding }))
            }
            className={cn(
              'h-5 w-9 rounded-full relative cursor-pointer transition-colors shrink-0',
              branding.useTenantBranding ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-700'
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-2xs transition-all',
                branding.useTenantBranding ? 'right-0.5' : 'left-0.5'
              )}
            />
          </button>
        </div>

        {/* Logo Upload */}
        <div className="space-y-3">
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Organization Logo
          </label>
          <div className="flex items-start gap-5">
            <div className="relative group">
              <div className="h-20 w-20 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-dashed border-zinc-300 dark:border-zinc-700 flex items-center justify-center overflow-hidden transition-colors group-hover:border-indigo-500/60">
                {branding.logoUrl ? (
                  <img src={branding.logoUrl} alt="Logo" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon className="h-6 w-6 text-zinc-400 dark:text-zinc-500" />
                )}
              </div>
              {branding.logoUrl && (
                <button
                  type="button"
                  onClick={removeLogo}
                  aria-label="Remove logo"
                  className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xs hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="flex-1 space-y-2">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleLogoUpload}
                accept="image/*"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={CONFIGURE_SECONDARY_BTN}
              >
                <Upload size={14} />
                Choose Logo
              </button>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                PNG, JPG or WebP. Max 2MB. Recommended size 512x512px.
              </p>
            </div>
          </div>
        </div>

        {/* Brand Colors */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-5 border-t border-zinc-200/80 dark:border-zinc-800">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Primary Brand Color
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={branding.primaryColor}
                onChange={(e) =>
                  setBranding((prev: any) => ({ ...prev, primaryColor: e.target.value }))
                }
                className="h-9 w-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent p-0.5 overflow-hidden cursor-pointer shrink-0"
              />
              <input
                type="text"
                value={branding.primaryColor}
                onChange={(e) =>
                  setBranding((prev: any) => ({ ...prev, primaryColor: e.target.value }))
                }
                className={cn(CONFIGURE_INPUT, 'font-mono uppercase')}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Accent Color
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={branding.accentColor}
                onChange={(e) =>
                  setBranding((prev: any) => ({ ...prev, accentColor: e.target.value }))
                }
                className="h-9 w-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent p-0.5 overflow-hidden cursor-pointer shrink-0"
              />
              <input
                type="text"
                value={branding.accentColor}
                onChange={(e) =>
                  setBranding((prev: any) => ({ ...prev, accentColor: e.target.value }))
                }
                className={cn(CONFIGURE_INPUT, 'font-mono uppercase')}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Experience & Theme Panel */}
      <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-5')}>
        <ConfigureCardHeader
          icon={<Sparkles size={15} />}
          tone="violet"
          title="Platform Theme Experience"
          description="Control visual feel, AI layout recommendations, and dark mode enforcement."
        />

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4 p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                Aesthetic Intelligence (AI)
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Allow AI to suggest UI improvements based on user behavior.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(branding.aiEnabled)}
              onClick={() => setBranding((prev: any) => ({ ...prev, aiEnabled: !prev.aiEnabled }))}
              className={cn(
                'h-5 w-9 rounded-full relative cursor-pointer transition-colors shrink-0',
                branding.aiEnabled ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-700'
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-2xs transition-all',
                  branding.aiEnabled ? 'right-0.5' : 'left-0.5'
                )}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                Force Dark Mode
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Enforce a high-contrast dark theme for all organization members.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(branding.forceDarkMode)}
              onClick={() =>
                setBranding((prev: any) => ({ ...prev, forceDarkMode: !prev.forceDarkMode }))
              }
              className={cn(
                'h-5 w-9 rounded-full relative cursor-pointer transition-colors shrink-0',
                branding.forceDarkMode ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-700'
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-2xs transition-all',
                  branding.forceDarkMode ? 'right-0.5' : 'left-0.5'
                )}
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
