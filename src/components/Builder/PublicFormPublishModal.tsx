import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../config';
import { useAuth } from '../../hooks/useAuth';
import { usePlatform } from '../../hooks/usePlatform';
import {
  X,
  Globe,
  Code,
  Terminal,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  Palette,
  Share2,
  CheckCircle2,
  Lock,
  Gauge,
  Layout,
  Monitor,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';
import { AuroraModal } from '../UI/AuroraModal';

interface PublicFormPublishModalProps {
  isOpen: boolean;
  onClose: () => void;
  moduleId: string;
  moduleName: string;
  formId?: string;
  formName?: string;
}

type PublishTab = 'link' | 'embed' | 'security' | 'styling';
type ThemeMode = 'auto' | 'light' | 'dark' | 'indigo';

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={() => onChange(!checked)}
    className={cn(
      'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900',
      checked ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'
    )}
  >
    <span
      className={cn(
        'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out',
        checked ? 'translate-x-5' : 'translate-x-0'
      )}
    />
  </button>
);

export const PublicFormPublishModal: React.FC<PublicFormPublishModalProps> = ({
  isOpen,
  onClose,
  moduleId,
  moduleName: _moduleName,
  formId,
  formName = 'Standard Intake Form',
}) => {
  const { session } = useAuth();
  const token = (session as any)?.access_token || (typeof window !== 'undefined' ? localStorage.getItem('aurora_token') : '') || '';
  const { tenant } = usePlatform();
  const [activeTab, setActiveTab] = useState<PublishTab>('link');
  const [isPublicEnabled, setIsPublicEnabled] = useState(true);
  const [enableCaptcha, setEnableCaptcha] = useState(true);
  const [rateLimitPerHour, setRateLimitPerHour] = useState(60);
  const [themeMode, setThemeMode] = useState<ThemeMode>('auto');
  const [hideHeader, setHideHeader] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [loadedFormRow, setLoadedFormRow] = useState<any>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedIframe, setCopiedIframe] = useState(false);
  const [copiedReact, setCopiedReact] = useState(false);
  const [prefillEmail, setPrefillEmail] = useState('');
  const [mintingPrefill, setMintingPrefill] = useState(false);
  const [mintedPrefillUrl, setMintedPrefillUrl] = useState<string | null>(null);

  const handleMintPrefillLink = async () => {
    if (!formId || !tenant?.id) {
      toast.error('Please save the form first.');
      return;
    }
    setMintingPrefill(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/forms/${encodeURIComponent(formId)}/prefill-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          prefillData: prefillEmail.trim() ? { email: prefillEmail.trim() } : {},
          ttlSeconds: 7 * 24 * 60 * 60,
        }),
      });
      if (!res.ok) throw new Error('Failed to generate prefill link');
      const data = await res.json();
      const fullUrl = `${origin}${data.publicPath}`;
      setMintedPrefillUrl(fullUrl);
      navigator.clipboard.writeText(fullUrl).catch(() => {});
      toast.success('Signed 7-day prefill link copied to clipboard!');
    } catch (err: any) {
      toast.error(err?.message || 'Could not generate prefill link');
    } finally {
      setMintingPrefill(false);
    }
  };

  // Hydrate persisted publicAccess settings from backend when modal opens
  useEffect(() => {
    if (!isOpen || !formId || !tenant?.id) return;
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/forms/${encodeURIComponent(formId)}`, {
      headers: {
        'x-tenant-id': tenant.id,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setLoadedFormRow(data);
        const pa = data.settings?.publicAccess || data.schema?.settings?.publicAccess || {};
        setIsPublicEnabled(data.status === 'PUBLISHED' && pa.enabled !== false);
        setEnableCaptcha(Boolean(pa.enableCaptcha));
        setRateLimitPerHour(Number(pa.rateLimitPerHour) || 60);
        setThemeMode((pa.themeMode as ThemeMode) || 'auto');
        setHideHeader(Boolean(pa.hideHeader));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, formId, tenant?.id, token]);

  const handleSavePublishSettings = async () => {
    if (!formId || !tenant?.id) {
      toast.error('Please save the form first before publishing.');
      return;
    }
    setSavingSettings(true);
    try {
      const existingSchema =
        loadedFormRow?.schema && typeof loadedFormRow.schema === 'object' ? loadedFormRow.schema : {};
      const nextSchema = {
        ...existingSchema,
        usage: isPublicEnabled ? (existingSchema.usage === 'portal_site' ? 'portal_site' : 'public_link') : existingSchema.usage || 'workspace_create',
        settings: {
          ...(existingSchema.settings || {}),
          publicAccess: {
            ...((existingSchema.settings || {}).publicAccess || {}),
            enabled: isPublicEnabled,
            enableCaptcha,
            rateLimitPerHour,
            themeMode,
            hideHeader,
          },
        },
      };

      const res = await fetch(`${API_BASE_URL}/api/forms/${encodeURIComponent(formId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: loadedFormRow?.name || formName,
          status: isPublicEnabled ? 'PUBLISHED' : 'DRAFT',
          schema: nextSchema,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to save publishing settings');
      }
      toast.success(isPublicEnabled ? 'Form published live!' : 'Public access disabled (saved as Draft).');
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save publishing settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://app.aurora.io';
  const publicUrl = formId
    ? `${origin}/public/forms/${encodeURIComponent(formId)}`
    : `${origin}/portal?moduleId=${encodeURIComponent(moduleId || '')}`;

  const embedUrl =
    publicUrl +
    (hideHeader || themeMode !== 'auto'
      ? (publicUrl.includes('?') ? '&' : '?') +
        [hideHeader ? 'minimal=true' : '', themeMode !== 'auto' ? `theme=${themeMode}` : '']
          .filter(Boolean)
          .join('&')
      : '');

  const iframeSnippet = `<iframe
  src="${embedUrl}"
  width="100%"
  height="720"
  frameborder="0"
  loading="lazy"
  allow="camera; microphone; geolocation"
  style="border-radius: 16px; border: 1px solid rgba(0, 0, 0, 0.1); width: 100%;"
></iframe>`;

  const reactSnippet = `<!-- Aurora Dynamic Form Embed (HTML / Vanilla JS) -->
<div id="aurora-form-${formId || 'embed'}"></div>
<script>
  (function () {
    var iframe = document.createElement('iframe');
    iframe.src = "${embedUrl}";
    iframe.style.width = "100%";
    iframe.style.minHeight = "720px";
    iframe.style.border = "1px solid rgba(0,0,0,0.1)";
    iframe.style.borderRadius = "16px";
    document.getElementById("aurora-form-${formId || 'embed'}").appendChild(iframe);
  })();
</script>`;

  const handleCopy = (text: string, type: 'link' | 'iframe' | 'react') => {
    navigator.clipboard.writeText(text);
    if (type === 'link') {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } else if (type === 'iframe') {
      setCopiedIframe(true);
      setTimeout(() => setCopiedIframe(false), 2000);
    } else {
      setCopiedReact(true);
      setTimeout(() => setCopiedReact(false), 2000);
    }
    toast.success('Copied to clipboard!');
  };

  const themeLabels: Record<ThemeMode, string> = {
    auto: 'Auto',
    light: 'Light',
    dark: 'Dark',
    indigo: 'Indigo',
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-4xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col h-[620px] max-h-[88vh]"
    >
      {/* Clean Google-style Header */}
      <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400 shrink-0">
            <Globe size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight truncate">
                Public Form Publishing &amp; Embed Studio
              </h2>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0',
                  isPublicEnabled
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/25'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
                )}
              >
                <span
                  className={cn(
                    'w-1.5 h-1.5 rounded-full',
                    isPublicEnabled ? 'bg-emerald-500' : 'bg-zinc-400'
                  )}
                />
                {isPublicEnabled ? 'Live' : 'Paused'}
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              Publish <span className="font-medium text-zinc-700 dark:text-zinc-300">{formName}</span> for external intake with zero authentication.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.open(publicUrl, '_blank')}
            className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink size={13} className="text-zinc-500 dark:text-zinc-400" />
            <span>Open Live Portal</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* 2-Column Split Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Navigation Rail */}
        <div className="w-60 border-r border-zinc-200 dark:border-zinc-800 p-4 flex flex-col justify-between gap-5 shrink-0 bg-zinc-50/70 dark:bg-zinc-950/40 overflow-y-auto custom-scrollbar">
          <div className="space-y-5">
            {/* Distribution Group */}
            <div className="space-y-1">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 px-2.5 block mb-1.5">
                Distribution
              </span>
              {[
                { id: 'link' as const, label: 'Share Link', icon: Share2 },
                { id: 'embed' as const, label: 'iFrame & Embed', icon: Code },
              ].map((nav) => {
                const IconComp = nav.icon;
                const isActive = activeTab === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => setActiveTab(nav.id)}
                    className={cn(
                      'w-full px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2.5 cursor-pointer',
                      isActive
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-white'
                    )}
                  >
                    <IconComp
                      size={15}
                      className={isActive ? 'text-white' : 'text-indigo-500 dark:text-indigo-400'}
                    />
                    <span>{nav.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Configuration Group */}
            <div className="space-y-1 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 px-2.5 block mb-1.5">
                Configuration
              </span>
              {[
                { id: 'security' as const, label: 'Security & Anti-Spam', icon: ShieldCheck },
                { id: 'styling' as const, label: 'Styling & Themes', icon: Palette },
              ].map((nav) => {
                const IconComp = nav.icon;
                const isActive = activeTab === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => setActiveTab(nav.id)}
                    className={cn(
                      'w-full px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2.5 cursor-pointer',
                      isActive
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-white'
                    )}
                  >
                    <IconComp
                      size={15}
                      className={isActive ? 'text-white' : 'text-sky-500 dark:text-sky-400'}
                    />
                    <span>{nav.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Configuration Summary */}
          <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 space-y-2">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
              Current Settings
            </span>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">Access</span>
                <span
                  className={cn(
                    'font-medium',
                    isPublicEnabled
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-zinc-500 dark:text-zinc-400'
                  )}
                >
                  {isPublicEnabled ? 'Public' : 'Disabled'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">Turnstile</span>
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  {enableCaptcha ? 'Enabled' : 'Off'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">Rate Limit</span>
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  {rateLimitPerHour}/hr
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">Theme</span>
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  {themeLabels[themeMode]}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Main Content Pane */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 p-6 space-y-5 overflow-y-auto custom-scrollbar">
          {activeTab === 'link' && (
            <>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Share Direct Link
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Distribute a standalone portal link for external visitors to fill and submit this form.
                </p>
              </div>

              <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Direct Public Intake URL
                  </label>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-200/80 dark:border-emerald-500/20">
                    <Lock size={10} />
                    HTTPS Encrypted
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={publicUrl}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3.5 py-2 text-xs text-zinc-800 dark:text-zinc-200 font-mono focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy(publicUrl, 'link')}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-medium transition-colors flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
                  >
                    {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Globe size={17} />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                      Public Access Switch
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                      Allow external visitors to view and submit records through this URL without signing in.
                    </p>
                  </div>
                </div>

                <ToggleSwitch
                  checked={isPublicEnabled}
                  onChange={setIsPublicEnabled}
                  ariaLabel="Toggle public access"
                />
              </div>

              {/* Signed Prefill Link Generator */}
              <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl space-y-3">
                <div>
                  <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                    Create Signed Prefill Link (7-Day Expiry)
                  </h4>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Generate a tamper-proof prefilled link to send to a specific contact or customer.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="email"
                    value={prefillEmail}
                    onChange={(e) => setPrefillEmail(e.target.value)}
                    placeholder="Optional recipient email to prefill (e.g. jane@example.com)"
                    className="flex-1 h-9 px-3 rounded-xl text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={mintingPrefill || !formId}
                    onClick={handleMintPrefillLink}
                    className="h-9 px-3.5 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white transition-colors shrink-0 cursor-pointer"
                  >
                    {mintingPrefill ? 'Creating...' : 'Create & Copy'}
                  </button>
                </div>
                {mintedPrefillUrl && (
                  <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-lg px-3 py-1.5">
                    {mintedPrefillUrl}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'embed' && (
            <>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Embed in Website or App
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Drop the responsive HTML iframe onto any web page or use the JavaScript embed snippet.
                </p>
              </div>

              <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Code size={15} className="text-indigo-600 dark:text-indigo-400" />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                      Responsive HTML iFrame Embed
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(iframeSnippet, 'iframe')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    {copiedIframe ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    <span>{copiedIframe ? 'Copied' : 'Copy iFrame'}</span>
                  </button>
                </div>
                <pre className="p-4 bg-zinc-950 text-emerald-400 font-mono text-xs rounded-xl overflow-x-auto border border-zinc-800 leading-relaxed">
                  {iframeSnippet}
                </pre>
              </div>

              <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Terminal size={15} className="text-indigo-600 dark:text-indigo-400" />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                      HTML / JavaScript Embed
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(reactSnippet, 'react')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    {copiedReact ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    <span>{copiedReact ? 'Copied' : 'Copy Component'}</span>
                  </button>
                </div>
                <pre className="p-4 bg-zinc-950 text-indigo-300 font-mono text-xs rounded-xl overflow-x-auto border border-zinc-800 leading-relaxed">
                  {reactSnippet}
                </pre>
              </div>
            </>
          )}

          {activeTab === 'security' && (
            <>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Security &amp; Anti-Spam Protection
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Safeguard your public intake endpoint from automated bots and submission floods.
                </p>
              </div>

              <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <ShieldCheck size={17} />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                      Cloudflare Turnstile Anti-Bot Protection
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                      Silently verifies human visitors to eliminate spam submissions without frustrating image puzzles.
                    </p>
                  </div>
                </div>

                <ToggleSwitch
                  checked={enableCaptcha}
                  onChange={setEnableCaptcha}
                  ariaLabel="Toggle Cloudflare Turnstile anti-bot protection"
                />
              </div>

              <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200/70 dark:border-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <Gauge size={17} />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                      Rate Limiting Threshold
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                      Maximum allowable form submissions per IP address per hour.
                    </p>
                  </div>
                </div>

                <select
                  value={rateLimitPerHour}
                  onChange={(e) => setRateLimitPerHour(Number(e.target.value))}
                  className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white font-medium focus:outline-none focus:border-indigo-500 transition-colors shrink-0 cursor-pointer"
                >
                  <option value={10}>10 submissions / hr</option>
                  <option value={30}>30 submissions / hr</option>
                  <option value={60}>60 submissions / hr</option>
                  <option value={120}>120 submissions / hr</option>
                </select>
              </div>
            </>
          )}

          {activeTab === 'styling' && (
            <>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Styling &amp; Embed Themes
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Match the embedded form appearance to your brand or host website.
                </p>
              </div>

              <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl space-y-3">
                <label className="text-xs font-semibold text-zinc-900 dark:text-white block">
                  Form Embed Color Theme
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    {
                      id: 'auto' as const,
                      label: 'Auto (System)',
                      icon: Monitor,
                      preview: 'bg-gradient-to-br from-white via-zinc-100 to-zinc-800 border-zinc-300 dark:border-zinc-600',
                    },
                    {
                      id: 'light' as const,
                      label: 'Clean Light',
                      icon: Sun,
                      preview: 'bg-white border-zinc-200',
                    },
                    {
                      id: 'dark' as const,
                      label: 'Midnight Dark',
                      icon: Moon,
                      preview: 'bg-zinc-900 border-zinc-700',
                    },
                    {
                      id: 'indigo' as const,
                      label: 'Aurora Indigo',
                      icon: Sparkles,
                      preview: 'bg-gradient-to-br from-indigo-600 to-violet-600 border-indigo-500',
                    },
                  ].map((thm) => {
                    const IconComp = thm.icon;
                    const isSelected = themeMode === thm.id;
                    return (
                      <button
                        key={thm.id}
                        type="button"
                        onClick={() => setThemeMode(thm.id)}
                        className={cn(
                          'p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-2.5',
                          isSelected
                            ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-500 text-indigo-700 dark:text-indigo-300 shadow-xs'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-indigo-400/60 dark:hover:border-indigo-500/40'
                        )}
                      >
                        <div className={cn('h-10 w-full rounded-lg border', thm.preview)} />
                        <div className="flex items-center gap-1.5">
                          <IconComp size={13} className="shrink-0" />
                          <span className="text-xs font-medium truncate">{thm.label}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-violet-500/10 border border-violet-200/70 dark:border-violet-500/20 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                    <Layout size={17} />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                      Minimalist Mode (Hide Header)
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                      Omits title headers and portal navigation for seamless inline embedding.
                    </p>
                  </div>
                </div>

                <ToggleSwitch
                  checked={hideHeader}
                  onChange={setHideHeader}
                  ariaLabel="Toggle minimalist mode"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Clean Google-style Footer */}
      <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 bg-white dark:bg-zinc-900 shrink-0">
        <div className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:flex items-center gap-1.5">
          <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
            Esc
          </span>
          <span>to cancel</span>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Close
          </button>

          <button
            type="button"
            disabled={savingSettings}
            onClick={handleSavePublishSettings}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium transition-colors shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 size={14} />
            <span>{savingSettings ? 'Saving...' : 'Save & Publish Live'}</span>
          </button>
        </div>
      </div>
    </AuroraModal>
  );
};
