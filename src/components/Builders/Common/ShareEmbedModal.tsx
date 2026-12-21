import React, { useState } from 'react';
import { Copy, Check, Code, Globe, Terminal, ExternalLink } from 'lucide-react';
import { AuroraModal, AuroraModalHeader } from '../../UI/AuroraModal';
import { toast } from 'sonner';

export interface ShareEmbedModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityName: string;
  entityId: string;
  entityType: 'Form' | 'Report' | 'Workflow' | 'Metric';
  moduleId?: string;
  tenantId?: string;
  variant?: string;
}

export const ShareEmbedModal: React.FC<ShareEmbedModalProps> = ({
  isOpen,
  onClose,
  entityName,
  entityId,
  entityType,
  moduleId: _moduleId,
  tenantId,
  variant = 'standard',
}) => {
  const [activeTab, setActiveTab] = useState<'link' | 'iframe' | 'react'>('link');
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.aurora.io';

  const publicUrl =
    entityType === 'Metric'
      ? `${origin}/embed/metric/${encodeURIComponent(entityId)}?tenantId=${encodeURIComponent(tenantId || 't1')}&variant=${encodeURIComponent(variant)}`
      : entityType === 'Form'
        ? `${origin}/public/forms/${encodeURIComponent(entityId)}`
        : entityType === 'Report'
          ? `${origin}/workspace/settings/platform-modules/report-management?reportId=${encodeURIComponent(entityId)}`
          : `${origin}/public/${entityType.toLowerCase()}/${encodeURIComponent(entityId)}`;

  const iframeHeight = entityType === 'Metric' ? '260px' : '680px';
  const iframeSnippet = `<iframe\n  src="${publicUrl}${entityType === 'Form' ? '?minimal=true' : ''}"\n  width="100%"\n  height="${iframeHeight}"\n  frameborder="0"\n  loading="lazy"\n  style="border-radius: 16px; border: 1px solid rgba(0,0,0,0.08); width: 100%;"\n></iframe>`;

  const slugPrefix = entityType.toLowerCase();
  const reactSnippet =
    entityType === 'Metric'
      ? `<!-- Aurora Metric Embed -->\n<iframe src="${publicUrl}" width="100%" height="${iframeHeight}" frameborder="0"></iframe>`
      : entityType === 'Report'
        ? `// Aurora Report API Embed Example\nconst res = await fetch("${origin}/api/reports/${encodeURIComponent(entityId)}/execute", {\n  method: "POST",\n  headers: { "Authorization": "Bearer <YOUR_API_KEY>", "x-tenant-id": "${tenantId || '<TENANT_ID>'}", "Content-Type": "application/json" },\n  body: JSON.stringify({ filters: {} })\n});\nconst reportData = await res.json();`
        : `<!-- Aurora ${entityType} Script Embed -->\n<div id="aurora-${slugPrefix}-${entityId}"></div>\n<script>\n  (function () {\n    var f = document.createElement('iframe');\n    f.src = "${publicUrl}?minimal=true";\n    f.style.width = "100%";\n    f.style.minHeight = "${iframeHeight}";\n    f.style.border = "0";\n    document.getElementById("aurora-${slugPrefix}-${entityId}").appendChild(f);\n  })();\n</script>`;

  const getActiveSnippet = () => {
    if (activeTab === 'link') return publicUrl;
    if (activeTab === 'iframe') return iframeSnippet;
    return reactSnippet;
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(getActiveSnippet());
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
    >
      <AuroraModalHeader
        title={`Share & Embed: ${entityName}`}
        subtitle={`Copy a link or developer snippet for this ${entityType.toLowerCase()}.`}
        onClose={onClose}
      />
      <div className="p-6 space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Choose a sharing format below.
          </p>
          {(entityType === 'Form' || entityType === 'Metric' || entityType === 'Report') && (
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
            >
              <span>
                {entityType === 'Metric'
                  ? 'Open Live Embed'
                  : entityType === 'Report'
                    ? 'Open Report'
                    : 'Open Live Form'}
              </span>
              <ExternalLink size={12} />
            </a>
          )}
        </div>

        {/* Export Tabs */}
        <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-950 p-1 rounded-xl border border-zinc-200/70 dark:border-zinc-800">
          {[
            { id: 'link', label: entityType === 'Report' ? 'Direct Link' : 'Public Link', icon: Globe },
            { id: 'iframe', label: 'HTML iFrame', icon: Code },
            { id: 'react', label: entityType === 'Report' ? 'Developer API' : 'Script Embed', icon: Terminal },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <tab.icon size={14} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Snippet Code Box */}
        <div className="relative">
          <textarea
            readOnly
            rows={6}
            value={getActiveSnippet()}
            className="w-full font-mono text-xs p-4 bg-zinc-950 text-zinc-200 border border-zinc-800 rounded-xl focus:outline-none resize-none leading-relaxed"
          />

          <button
            type="button"
            onClick={handleCopy}
            className="absolute right-3 top-3 flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-3 py-1.5 rounded-lg shadow-sm transition-all cursor-pointer"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          {activeTab === 'link' &&
            (entityType === 'Report'
              ? 'Direct workspace URL to open this report in Aurora.'
              : 'Direct shareable URL accessible by external users, applicants, or clients.')}
          {activeTab === 'iframe' &&
            'Standard HTML embed code for portals, intranets, or external sites.'}
          {activeTab === 'react' &&
            (entityType === 'Report'
              ? 'Fetch live report datasets programmatically using a scoped Developer API key (execute:reports).'
              : 'Embed snippet for custom portals or web applications.')}
        </p>
      </div>
    </AuroraModal>
  );
};
