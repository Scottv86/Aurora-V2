import React, { useState, useMemo } from 'react';
import { Copy, Check, Download, FileCode2, FileJson, Printer } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
} from '../UI/AuroraModal';
import { Button } from '../UI/Primitives';
import type { BrandKit } from '../../services/brandKitService';
import { toast } from 'sonner';

interface BrandExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  brand: BrandKit;
}

export const BrandExportModal: React.FC<BrandExportModalProps> = ({
  isOpen,
  onClose,
  brand,
}) => {
  const [format, setFormat] = useState<'css' | 'json'>('css');
  const [copied, setCopied] = useState(false);

  const cssTokens = useMemo(() => {
    const c = brand.colors;
    const t = brand.typography;
    const s = brand.styling;
    const chartLines = (c.chartPalette || [])
      .map((hex, i) => `  --brand-chart-${i + 1}: ${hex};`)
      .join('\n');

    const scale = t.scale || {};
    const typeLines = (['h1', 'h2', 'h3', 'body', 'label'] as const)
      .map((role) => {
        const r = scale[role];
        if (!r) return '';
        return `  --brand-${role}-size: ${r.size};\n  --brand-${role}-weight: ${r.weight};\n  --brand-${role}-leading: ${r.lineHeight};`;
      })
      .filter(Boolean)
      .join('\n');

    const darkBlock = c.dark
      ? `\n\n.dark {\n  --brand-primary: ${c.dark.primary || c.primary};\n  --brand-background: ${c.dark.background || '#18181b'};\n  --brand-surface: ${c.dark.surface || '#09090b'};\n  --brand-text: ${c.dark.text || '#fafafa'};\n  --brand-muted: ${c.dark.muted || '#a1a1aa'};\n  --brand-border: ${c.dark.border || '#27272a'};\n}`
      : '';

    return `/* ${brand.name} — Aurora Brand Tokens */
:root {
  --brand-primary: ${c.primary};
  --brand-secondary: ${c.secondary};
  --brand-accent: ${c.accent};
  --brand-background: ${c.background || '#ffffff'};
  --brand-surface: ${c.surface || '#f8fafc'};
  --brand-text: ${c.text || '#0f172a'};
  --brand-muted: ${c.muted || '#64748b'};
  --brand-border: ${c.border || '#e2e8f0'};
  --brand-success: ${c.success || '#10b981'};
  --brand-warning: ${c.warning || '#f59e0b'};
  --brand-danger: ${c.danger || '#ef4444'};
  --brand-info: ${c.info || '#0ea5e9'};
${chartLines}
  --brand-font-heading: '${t.headingFont}', sans-serif;
  --brand-font-body: '${t.bodyFont}', sans-serif;
${typeLines ? `${typeLines}\n` : ''}  --brand-radius: ${s.borderRadius || '12px'};
}${darkBlock}`;
  }, [brand]);

  const jsonTokens = useMemo(() => {
    return JSON.stringify(
      {
        name: brand.name,
        slug: brand.slug,
        description: brand.description || '',
        colors: brand.colors,
        typography: brand.typography,
        styling: brand.styling,
        voiceAndTone: brand.voiceAndTone,
        emailDefaults: brand.emailDefaults,
      },
      null,
      2
    );
  }, [brand]);

  const activeContent = format === 'css' ? cssTokens : jsonTokens;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeContent);
      setCopied(true);
      toast.success(`Copied ${format.toUpperCase()} tokens to clipboard.`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Unable to copy to clipboard.');
    }
  };

  const handleDownload = () => {
    const mime = format === 'css' ? 'text/css' : 'application/json';
    const ext = format === 'css' ? 'css' : 'json';
    const blob = new Blob([activeContent], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${brand.slug || 'brand'}-tokens.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Downloaded ${brand.slug || 'brand'}-tokens.${ext}`);
  };

  const handlePrintGuidelines = () => {
    const c = brand.colors;
    const t = brand.typography;
    const v = brand.voiceAndTone || {};
    const e = brand.emailDefaults || {};
    const logo = brand.assets?.logoDark || brand.assets?.logoLight || '';

    const escapeHtml = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const swatchesHtml = [
      { label: 'Primary', hex: c.primary },
      { label: 'Secondary', hex: c.secondary },
      { label: 'Accent', hex: c.accent },
      ...(c.chartPalette || []).map((hex, i) => ({ label: `Chart ${i + 1}`, hex })),
    ]
      .map(
        (sw) => `
      <div style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
        <div style="height:56px;background:${escapeHtml(sw.hex)};"></div>
        <div style="padding:8px 10px;font-size:12px;">
          <div style="font-weight:600;color:#0f172a;">${escapeHtml(sw.label)}</div>
          <div style="font-family:monospace;color:#64748b;font-size:11px;">${escapeHtml(sw.hex.toUpperCase())}</div>
        </div>
      </div>`
      )
      .join('');

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(brand.name)} — Brand Guidelines</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(t.headingFont)}:wght@600;700;800&family=${encodeURIComponent(t.bodyFont)}:wght@400;500;600&display=swap" />
  <style>
    body { font-family: '${escapeHtml(t.bodyFont)}', system-ui, sans-serif; color: #0f172a; margin: 0; padding: 40px; max-width: 900px; margin-inline: auto; }
    h1, h2, h3 { font-family: '${escapeHtml(t.headingFont)}', system-ui, sans-serif; margin: 0; }
    .section { margin-top: 28px; padding-top: 20px; border-top: 1px solid #e2e8f0; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 12px; margin-top: 12px; }
    @media print { body { padding: 20px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:20px;border-bottom:3px solid ${escapeHtml(c.primary)};">
    <div>
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:${escapeHtml(c.primary)};font-weight:700;">Brand Guidelines</div>
      <h1 style="font-size:28px;margin-top:4px;">${escapeHtml(brand.name)}</h1>
      ${v.tagline ? `<p style="margin:6px 0 0;color:#475569;font-size:14px;">${escapeHtml(v.tagline)}</p>` : ''}
    </div>
    ${logo ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(brand.name)}" style="max-height:48px;max-width:180px;object-fit:contain;" />` : ''}
  </div>

  ${brand.description ? `<p style="margin-top:16px;font-size:13px;color:#475569;line-height:1.6;">${escapeHtml(brand.description)}</p>` : ''}

  <div class="section">
    <h2 style="font-size:16px;">Colour Palette</h2>
    <div class="grid">${swatchesHtml}</div>
  </div>

  <div class="section">
    <h2 style="font-size:16px;">Typography &amp; Style</h2>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:12px;">
      <div style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;">
        <div style="font-size:11px;color:#64748b;">Heading Font</div>
        <div style="font-family:'${escapeHtml(t.headingFont)}',sans-serif;font-size:20px;font-weight:700;margin-top:4px;">${escapeHtml(t.headingFont)}</div>
      </div>
      <div style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;">
        <div style="font-size:11px;color:#64748b;">Body Font</div>
        <div style="font-family:'${escapeHtml(t.bodyFont)}',sans-serif;font-size:16px;margin-top:4px;">${escapeHtml(t.bodyFont)} — Clear, readable body copy.</div>
      </div>
    </div>
  </div>

  <div class="section">
    <h2 style="font-size:16px;">Voice &amp; Tone</h2>
    <p style="font-size:13px;margin:8px 0 0;"><strong>Tone:</strong> ${escapeHtml(v.tone || 'Professional & Approachable')}</p>
    ${v.audiencePersona ? `<p style="font-size:13px;margin:6px 0 0;"><strong>Audience:</strong> ${escapeHtml(v.audiencePersona)}</p>` : ''}
    ${v.boilerplate ? `<p style="font-size:13px;margin:6px 0 0;color:#475569;">${escapeHtml(v.boilerplate)}</p>` : ''}
    ${Array.isArray(v.prohibitedWords) && v.prohibitedWords.length > 0 ? `<p style="font-size:12px;margin:8px 0 0;color:#64748b;"><strong>Words to avoid:</strong> ${escapeHtml(v.prohibitedWords.join(', '))}</p>` : ''}
  </div>

  ${e.socialLinks?.website || e.disclaimer ? `
  <div class="section">
    <h2 style="font-size:16px;">Communications &amp; Links</h2>
    ${e.socialLinks?.website ? `<p style="font-size:12px;margin:8px 0 0;"><strong>Website:</strong> ${escapeHtml(e.socialLinks.website)}</p>` : ''}
    ${e.disclaimer ? `<p style="font-size:11px;margin:8px 0 0;color:#64748b;font-style:italic;">${escapeHtml(e.disclaimer)}</p>` : ''}
  </div>` : ''}

  <div class="no-print" style="margin-top:32px;text-align:right;">
    <button onclick="window.print()" style="background:${escapeHtml(c.primary)};color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:600;cursor:pointer;">Print / Save as PDF</button>
  </div>
</body>
</html>`;

    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      toast.error('Please allow pop-ups to view the printable Brand Guidelines sheet.');
    }
  };

  return (
    <AuroraModal isOpen={isOpen} onClose={onClose} className="max-w-2xl max-h-[88vh]">
      <AuroraModalHeader
        title="Export Brand"
        subtitle="Download design tokens for developers or print a Brand Guidelines sheet."
        icon={<Download size={18} />}
        tone="indigo"
        onClose={onClose}
      />

      <div className="p-6 flex-1 overflow-y-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setFormat('css')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                format === 'css'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <FileCode2 size={13} />
              CSS Variables
            </button>
            <button
              type="button"
              onClick={() => setFormat('json')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                format === 'json'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <FileJson size={13} />
              JSON Tokens
            </button>
          </div>

          <button
            type="button"
            onClick={handlePrintGuidelines}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
          >
            <Printer size={13} />
            <span>Printable Guidelines Sheet</span>
          </button>
        </div>

        <pre className="p-4 rounded-xl bg-zinc-950 text-zinc-100 text-xs font-mono overflow-x-auto max-h-72 custom-scrollbar border border-zinc-800 select-text">
          {activeContent}
        </pre>
      </div>

      <AuroraModalFooter>
        <button type="button" onClick={onClose} className={AURORA_MODAL_CANCEL_BTN}>
          Close
        </button>
        <Button
          onClick={handleCopy}
          className="bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white text-xs font-medium px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
        >
          {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </Button>
        <Button
          onClick={handleDownload}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium px-4 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download size={14} />
          <span>Download .{format}</span>
        </Button>
      </AuroraModalFooter>
    </AuroraModal>
  );
};
