import React, { useState, useEffect } from 'react';
import { Palette, Check, Copy, Sparkles, Type } from 'lucide-react';
import { toast } from 'sonner';

export interface InlineBrandDesignPayload {
  title?: string;
  name?: string;
  description?: string;
  colors?: {
    primary?: string;
    secondary?: string;
    accent?: string;
    background?: string;
    surface?: string;
    text?: string;
    muted?: string;
    border?: string;
    success?: string;
    warning?: string;
    danger?: string;
    info?: string;
    dark?: {
      primary?: string;
      background?: string;
      surface?: string;
      text?: string;
      muted?: string;
      border?: string;
    };
    chartPalette?: string[];
  };
  swatches?: Array<{ label: string; hex: string }>;
  typography?: {
    headingFont?: string;
    bodyFont?: string;
    fontSizeScale?: 'compact' | 'medium' | 'spacious';
    scale?: Record<string, any>;
  };
  styling?: {
    borderRadius?: string;
    buttonStyle?: 'square' | 'rounded' | 'pill';
    buttonFill?: 'solid' | 'soft' | 'outline';
    buttonUppercase?: boolean;
    inputStyle?: 'outlined' | 'filled' | 'underlined';
    badgeStyle?: 'soft' | 'solid' | 'outline';
    badgeShape?: 'pill' | 'rounded';
    elevation?: 'flat' | 'subtle' | 'elevated';
    themeMode?: 'light' | 'dark' | 'system';
    headerLayout?: 'top_right' | 'centered' | 'minimal' | 'full_banner';
    headerSurface?: 'light' | 'dark' | 'primary';
    navLinkStyle?: 'underline' | 'pill' | 'minimal';
    loginLayout?: 'split' | 'centered';
  };
  voiceAndTone?: {
    tone?: string;
    tagline?: string;
    boilerplate?: string;
    audiencePersona?: string;
    prohibitedWords?: string[];
  };
}

function getContrastRatio(hexA: string, hexB: string): number {
  const parse = (h: string) => {
    const c = (h || '').replace('#', '').trim();
    if (!/^[0-9a-fA-F]{6}$/.test(c)) return null;
    const toL = (n: number) => {
      const s = n / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return (
      0.2126 * toL(parseInt(c.slice(0, 2), 16)) +
      0.7152 * toL(parseInt(c.slice(2, 4), 16)) +
      0.0722 * toL(parseInt(c.slice(4, 6), 16))
    );
  };
  const l1 = parse(hexA);
  const l2 = parse(hexB);
  if (l1 === null || l2 === null) return 0;
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(1));
}

function readableTextOn(bgHex: string): string {
  return getContrastRatio('#ffffff', bgHex) >= getContrastRatio('#0f172a', bgHex) ? '#ffffff' : '#0f172a';
}

export const BrandDesignStreamingCard: React.FC = () => (
  <div className="my-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-xs">
    <div className="px-3 py-2 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/80 flex items-center gap-2">
      <span className="w-4 h-4 rounded-md bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 animate-pulse">
        <Palette size={10} />
      </span>
      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
        Designing brand preview...
      </span>
    </div>
    <div className="p-3 space-y-2.5">
      <div className="grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded-lg border border-zinc-200/70 dark:border-zinc-800 overflow-hidden">
            <div className="h-9 bg-zinc-200/80 dark:bg-zinc-800 animate-pulse" />
            <div className="p-1.5 space-y-1">
              <div className="h-2 w-10 rounded bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
              <div className="h-1.5 w-12 rounded bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
            </div>
          </div>
        ))}
      </div>
      <div className="h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
    </div>
  </div>
);

export const InlineBrandDesignCard: React.FC<{
  payload: InlineBrandDesignPayload;
  onApply?: (payload: InlineBrandDesignPayload) => void;
}> = ({ payload, onApply }) => {
  const [applied, setApplied] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  // Dynamically load suggested Google Fonts for accurate specimen preview
  useEffect(() => {
    const fonts = Array.from(
      new Set([payload.typography?.headingFont, payload.typography?.bodyFont].filter(Boolean) as string[])
    );
    if (fonts.length === 0) return;
    const id = `aurora-chat-font-${fonts.join('-').replace(/[^a-zA-Z0-9]/g, '_')}`;
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${fonts.map((f) => `family=${encodeURIComponent(f)}:wght@400;600;700`).join('&')}&display=swap`;
    document.head.appendChild(link);
  }, [payload.typography?.headingFont, payload.typography?.bodyFont]);

  const colors = payload.colors || {};
  const swatches: Array<{ label: string; hex: string }> =
    Array.isArray(payload.swatches) && payload.swatches.length > 0
      ? payload.swatches
      : [
          ...(colors.primary ? [{ label: 'Primary', hex: colors.primary }] : []),
          ...(colors.secondary ? [{ label: 'Secondary', hex: colors.secondary }] : []),
          ...(colors.accent ? [{ label: 'Accent', hex: colors.accent }] : []),
          ...(colors.background ? [{ label: 'Background', hex: colors.background }] : []),
          ...(colors.surface ? [{ label: 'Surface', hex: colors.surface }] : []),
          ...(colors.text ? [{ label: 'Text', hex: colors.text }] : []),
          ...(colors.success ? [{ label: 'Success', hex: colors.success }] : []),
          ...(colors.warning ? [{ label: 'Warning', hex: colors.warning }] : []),
          ...(colors.danger ? [{ label: 'Error', hex: colors.danger }] : []),
        ];

  const primary = colors.primary || swatches[0]?.hex || '#4f46e5';
  const secondary = colors.secondary || swatches[1]?.hex || '#0ea5e9';
  const btnRadius =
    payload.styling?.buttonStyle === 'pill'
      ? '9999px'
      : payload.styling?.buttonStyle === 'square'
      ? '3px'
      : '8px';

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex.toUpperCase());
      setCopiedHex(hex);
      toast.success(`Copied ${hex.toUpperCase()}`);
      setTimeout(() => setCopiedHex(null), 1400);
    } catch {
      toast.error('Unable to copy colour.');
    }
  };

  const handleApplyClick = () => {
    if (onApply) {
      onApply(payload);
      setApplied(true);
      setTimeout(() => setApplied(false), 2000);
      return;
    }

    const detail = { patch: payload, handled: false };
    window.dispatchEvent(new CustomEvent('aurora:apply-brand-patch', { detail }));
    if (detail.handled) {
      setApplied(true);
      setTimeout(() => setApplied(false), 2000);
    } else {
      toast.info('Open Brand Studio to apply this design directly onto the canvas.');
    }
  };

  return (
    <div className="my-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-3 py-2 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-4 h-4 rounded-md flex items-center justify-center shrink-0"
            style={{ backgroundColor: primary }}
          >
            <Palette size={10} style={{ color: readableTextOn(primary) }} />
          </span>
          <span className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {payload.title || payload.name || 'Brand Design Proposal'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleApplyClick}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shrink-0 cursor-pointer"
        >
          {applied ? <Check size={11} /> : <Sparkles size={11} />}
          <span>{applied ? 'Applied' : 'Apply to Brand'}</span>
        </button>
      </div>

      <div className="p-3 space-y-3">
        {payload.description && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
            {payload.description}
          </p>
        )}

        {/* Colour Swatches Grid */}
        {swatches.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5">
            {swatches.map((sw, idx) => {
              const ratio = getContrastRatio('#ffffff', sw.hex);
              const badge = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : null;
              return (
                <button
                  key={`${sw.label}-${idx}`}
                  type="button"
                  onClick={() => handleCopyHex(sw.hex)}
                  title={`Click to copy ${sw.hex.toUpperCase()}`}
                  className="group rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden text-left hover:border-indigo-400 transition-colors cursor-pointer bg-zinc-50/50 dark:bg-zinc-950/50"
                >
                  <div
                    className="h-9 w-full flex items-end justify-between px-1.5 pb-1"
                    style={{ backgroundColor: sw.hex }}
                  >
                    {badge && (
                      <span className="text-[8px] font-bold px-1 rounded bg-black/25 text-white">
                        {badge}
                      </span>
                    )}
                    <span className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                      {copiedHex === sw.hex ? (
                        <Check size={10} style={{ color: readableTextOn(sw.hex) }} />
                      ) : (
                        <Copy size={10} style={{ color: readableTextOn(sw.hex) }} />
                      )}
                    </span>
                  </div>
                  <div className="px-1.5 py-1">
                    <div className="text-[10px] font-medium text-zinc-800 dark:text-zinc-200 truncate">
                      {sw.label}
                    </div>
                    <div className="text-[9px] font-mono text-zinc-400 uppercase truncate">
                      {sw.hex}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* 6-Series Chart Palette Strip */}
        {Array.isArray(colors.chartPalette) && colors.chartPalette.length > 0 && (
          <div className="space-y-1">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
              Chart Palette
            </div>
            <div className="flex h-3.5 rounded-md overflow-hidden border border-zinc-200 dark:border-zinc-800">
              {colors.chartPalette.map((hex, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleCopyHex(hex)}
                  title={`Chart ${i + 1}: ${hex.toUpperCase()}`}
                  className="flex-1 cursor-pointer"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Typography & Button Specimen */}
        {(payload.typography?.headingFont || payload.typography?.bodyFont || payload.styling) && (
          <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 space-y-2">
            {(payload.typography?.headingFont || payload.typography?.bodyFont) && (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div
                    className="text-sm font-bold text-zinc-900 dark:text-white truncate"
                    style={{ fontFamily: payload.typography?.headingFont || 'inherit' }}
                  >
                    {payload.typography?.headingFont || 'Heading Font'}
                  </div>
                  <div
                    className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate"
                    style={{ fontFamily: payload.typography?.bodyFont || 'inherit' }}
                  >
                    Body: {payload.typography?.bodyFont || 'Inter'}
                  </div>
                </div>
                <Type size={13} className="text-zinc-400 shrink-0" />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span
                className="px-2.5 py-1 text-[10px] font-semibold"
                style={{
                  backgroundColor: payload.styling?.buttonFill === 'outline' ? 'transparent' : primary,
                  color: payload.styling?.buttonFill === 'outline' ? primary : readableTextOn(primary),
                  border: `1px solid ${primary}`,
                  borderRadius: btnRadius,
                  textTransform: payload.styling?.buttonUppercase ? 'uppercase' : 'none',
                }}
              >
                Primary CTA
              </span>
              <span
                className="px-2.5 py-1 text-[10px] font-semibold"
                style={{
                  backgroundColor: `${secondary}1c`,
                  color: secondary,
                  borderRadius: btnRadius,
                }}
              >
                Secondary
              </span>
            </div>
          </div>
        )}

        {/* Voice & Tagline */}
        {(payload.voiceAndTone?.tagline || payload.voiceAndTone?.tone) && (
          <div
            className="px-2.5 py-2 rounded-lg text-[11px]"
            style={{ backgroundColor: `${primary}10`, borderLeft: `2px solid ${primary}` }}
          >
            {payload.voiceAndTone.tagline && (
              <div className="font-semibold text-zinc-900 dark:text-white">
                "{payload.voiceAndTone.tagline}"
              </div>
            )}
            {payload.voiceAndTone.tone && (
              <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Tone: {payload.voiceAndTone.tone}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
