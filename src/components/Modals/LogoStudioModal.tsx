import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Sparkles,
  Check,
  Download,
  Wand2,
  Sun,
  Moon,
  Globe,
  RotateCcw,
  Image as ImageIcon,
} from 'lucide-react';
import { Button, Input, AuroraSpinner } from '../UI/Primitives';
import { AuroraModal } from '../UI/AuroraModal';
import {
  LogoMarkType,
  LogoLayout,
  LogoGeneratorConfig,
  generateBrandLogoSuite,
  buildLogoSvg,
  svgToDataUrl,
  PRESET_LOGO_STYLES,
  GeneratedLogoResult,
} from '../../services/logoGeneratorEngine';
import { BrandKitService, type BrandColors, type BrandAssets } from '../../services/brandKitService';
import { useAuth } from '../../hooks/useAuth';
import { usePlatform } from '../../hooks/usePlatform';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

interface LogoStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  brandName: string;
  colors: BrandColors;
  currentAssets?: BrandAssets;
  onApplyAssets: (newAssets: Partial<BrandAssets>) => void;
}

const MARK_TYPES: Array<{ id: LogoMarkType; label: string; group: 'Geometric' | 'Tech' | 'Organic' | 'Monograms' }> = [
  { id: 'hexagon_shield', label: 'Hex Shield', group: 'Geometric' },
  { id: 'prism_cube', label: 'Prism Cube', group: 'Geometric' },
  { id: 'diamond_apex', label: 'Diamond Apex', group: 'Geometric' },
  { id: 'stacked_layers', label: 'Stacked Layers', group: 'Geometric' },
  { id: 'orbital_helix', label: 'Orbital Helix', group: 'Tech' },
  { id: 'wave_pulse', label: 'Wave Pulse', group: 'Tech' },
  { id: 'infinity_loop', label: 'Infinity Loop', group: 'Tech' },
  { id: 'quantum_core', label: 'Quantum Core', group: 'Tech' },
  { id: 'constellation', label: 'Constellation', group: 'Tech' },
  { id: 'cyber_spark', label: 'Cyber Spark', group: 'Tech' },
  { id: 'dynamic_wings', label: 'Dynamic Wings', group: 'Tech' },
  { id: 'bio_leaf', label: 'Bio Leaf', group: 'Organic' },
  { id: 'monogram_shield', label: 'Shield Initial', group: 'Monograms' },
  { id: 'monogram_circle', label: 'Circle Ring', group: 'Monograms' },
  { id: 'monogram_squircle', label: 'App Squircle', group: 'Monograms' },
];

export const LogoStudioModal: React.FC<LogoStudioModalProps> = ({
  isOpen,
  onClose,
  brandName: initialBrandName,
  colors,
  onApplyAssets,
}) => {
  const { session } = useAuth();
  const { tenant } = usePlatform();

  const [name, setName] = useState(initialBrandName || 'Aurora');
  const [tagline, setTagline] = useState('');
  const [markType, setMarkType] = useState<LogoMarkType>('hexagon_shield');
  const [markFilter, setMarkFilter] = useState<'All' | 'Geometric' | 'Tech' | 'Organic' | 'Monograms'>('All');
  const [layout, setLayout] = useState<LogoLayout>('horizontal');
  const [fontFamily, setFontFamily] = useState('Plus Jakarta Sans');
  const [letterSpacing, setLetterSpacing] = useState(0.5);
  const [monogramLetters, setMonogramLetters] = useState('');
  const [logoColors, setLogoColors] = useState({
    primary: colors.primary || '#4f46e5',
    secondary: colors.secondary || '#0ea5e9',
    accent: colors.accent || '#6366f1',
  });

  // AI Prompt State
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Sync brand name & colours when modal opens
  useEffect(() => {
    if (isOpen) {
      setName(initialBrandName || 'Aurora');
      const initials = (initialBrandName || 'Aurora')
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
      setMonogramLetters(initials || 'A');
      setLogoColors({
        primary: colors.primary || '#4f46e5',
        secondary: colors.secondary || '#0ea5e9',
        accent: colors.accent || '#6366f1',
      });
    }
  }, [isOpen, initialBrandName, colors.primary, colors.secondary, colors.accent]);

  const config: LogoGeneratorConfig = useMemo(
    () => ({
      brandName: name,
      tagline: tagline.trim() || undefined,
      markType,
      layout,
      colors: logoColors,
      fontFamily,
      letterSpacing,
      monogramLetters: monogramLetters.trim() || undefined,
    }),
    [name, tagline, markType, layout, logoColors, fontFamily, letterSpacing, monogramLetters]
  );

  const result: GeneratedLogoResult = useMemo(() => {
    return generateBrandLogoSuite(config);
  }, [config]);

  // Visual thumbnails for every mark type in current brand colours
  const markThumbnails = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of MARK_TYPES) {
      const svg = buildLogoSvg(
        {
          brandName: name,
          markType: m.id,
          layout: 'mark_only',
          colors: logoColors,
          monogramLetters: monogramLetters.trim() || undefined,
        },
        'light_surface'
      );
      map[m.id] = svgToDataUrl(svg);
    }
    return map;
  }, [name, logoColors, monogramLetters]);

  const filteredMarks = useMemo(
    () => (markFilter === 'All' ? MARK_TYPES : MARK_TYPES.filter((m) => m.group === markFilter)),
    [markFilter]
  );

  const handleApplyPreset = (preset: (typeof PRESET_LOGO_STYLES)[0]) => {
    setMarkType(preset.markType);
    setLayout(preset.layout);
    setFontFamily(preset.fontFamily);
    toast.success(`Applied "${preset.name}" style.`);
  };

  const handleApplyAll = () => {
    onApplyAssets({
      logoLight: result.dataUrlLight,
      logoDark: result.dataUrlDark,
      favicon: result.faviconDataUrl,
      iconMark: result.faviconDataUrl,
    });
    toast.success('Applied light logo, dark logo, and app icon to your brand.');
    onClose();
  };

  const handleApplyLightOnly = () => {
    onApplyAssets({ logoLight: result.dataUrlLight });
    toast.success('Applied logo for dark backgrounds.');
  };

  const handleApplyDarkOnly = () => {
    onApplyAssets({ logoDark: result.dataUrlDark });
    toast.success('Applied logo for light backgrounds.');
  };

  const handleApplyFaviconOnly = () => {
    onApplyAssets({ favicon: result.faviconDataUrl, iconMark: result.faviconDataUrl });
    toast.success('Applied browser & app icon.');
  };

  const handleDownloadSvg = (svgContent: string, filename: string) => {
    const blob = new Blob([svgContent], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Downloaded ${filename}`);
  };

  const handleDownloadPng = (dataUrl: string, filename: string) => {
    const img = new Image();
    img.onload = () => {
      const scale = 3;
      const w = (img.naturalWidth || 360) * scale;
      const h = (img.naturalHeight || 100) * scale;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success(`Downloaded ${filename}`);
      }, 'image/png');
    };
    img.src = dataUrl;
  };

  const handleAiSuggest = async () => {
    if (!aiPrompt.trim()) {
      toast.error('Please describe the style you want for your logo.');
      return;
    }

    setIsAiLoading(true);
    try {
      const data = await BrandKitService.generateAILogo(
        { prompt: aiPrompt, brandName: name },
        session?.access_token,
        tenant?.id
      );

      if (data.markType) setMarkType(data.markType as LogoMarkType);
      if (data.layout) setLayout(data.layout as LogoLayout);
      if (data.tagline) setTagline(data.tagline);
      if (data.fontFamily) setFontFamily(data.fontFamily);

      if (data.usedFallback) {
        toast.info(data.rationale || 'AI is currently unavailable — applied a curated logo preset.');
      } else {
        toast.success(data.rationale || 'Logo style updated.');
      }
    } catch (err: any) {
      toast.error(err.message || 'Unable to generate logo style.');
    } finally {
      setIsAiLoading(false);
    }
  };

  const resetLogoColors = () => {
    setLogoColors({
      primary: colors.primary || '#4f46e5',
      secondary: colors.secondary || '#0ea5e9',
      accent: colors.accent || '#6366f1',
    });
  };

  const safeFileSlug = (name || 'brand').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brand';

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      containerClassName="p-2 sm:p-4"
      className="max-w-[1480px] w-[96vw] h-[92vh] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col overflow-hidden"
    >
      {/* Studio Header */}
      <div className="h-14 px-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0 bg-white dark:bg-zinc-900">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-8 h-8 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs"
            style={{ backgroundColor: logoColors.primary }}
          >
            <Wand2 size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white tracking-tight flex items-center gap-2">
              <span className="truncate">Logo Studio</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20 shrink-0">
                SVG &amp; PNG
              </span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              Design scalable logos for light and dark surfaces plus an app icon using your brand palette.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            onClick={handleApplyAll}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Check size={14} />
            <span>Apply All to Brand</span>
          </Button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Studio Split Body */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
        {/* LEFT CONTROLS COLUMN (5 cols) */}
        <div className="lg:col-span-5 p-6 overflow-y-auto custom-scrollbar border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 space-y-6 bg-white dark:bg-zinc-900">
          {/* AI Style Assistant */}
          <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/20 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <Sparkles size={13} className="text-indigo-600 dark:text-indigo-400" />
                AI Style Assistant
              </span>
              {isAiLoading && <AuroraSpinner size={13} className="text-indigo-600 dark:text-indigo-400" />}
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="e.g. Clean geometric mark for a modern advisory firm..."
                value={aiPrompt}
                onChange={(e: any) => setAiPrompt(e.target.value)}
                onKeyDown={(e: any) => e.key === 'Enter' && handleAiSuggest()}
                className="text-xs bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white h-9"
              />
              <Button
                onClick={handleAiSuggest}
                disabled={isAiLoading || !aiPrompt.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium px-3.5 h-9 shrink-0 cursor-pointer"
              >
                Suggest
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['Minimalist Enterprise', 'Modern Tech SaaS', 'Organic Health'].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setAiPrompt(chip)}
                  className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-white/80 dark:bg-zinc-900/80 border border-indigo-200/60 dark:border-indigo-500/20 text-indigo-700 dark:text-indigo-300 hover:bg-white cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Visual Mark Symbol Picker (with live SVG thumbnails!) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Symbol Mark
              </label>
              <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
                {(['All', 'Geometric', 'Tech', 'Organic', 'Monograms'] as const).map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => setMarkFilter(grp)}
                    className={cn(
                      'px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer',
                      markFilter === grp
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    )}
                  >
                    {grp}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-4 gap-2">
              {filteredMarks.map((m) => {
                const isSelected = markType === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMarkType(m.id)}
                    className={cn(
                      'p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5',
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 shadow-xs'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    )}
                  >
                    <img
                      src={markThumbnails[m.id]}
                      alt={m.label}
                      className="w-8 h-8 object-contain"
                    />
                    <span className="text-[11px] font-medium truncate w-full">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Layout Arrangement */}
          <div className="space-y-2 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block">
              Layout
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'horizontal', label: 'Inline' },
                { id: 'vertical', label: 'Stacked' },
                { id: 'mark_only', label: 'Icon Only' },
                { id: 'wordmark_only', label: 'Text Only' },
              ].map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLayout(l.id as LogoLayout)}
                  className={cn(
                    'py-2 px-2 rounded-xl border text-xs font-medium text-center transition-all cursor-pointer',
                    layout === l.id
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  )}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Brand Text & Typography */}
          <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                  Wordmark Name
                </label>
                <Input
                  value={name}
                  onChange={(e: any) => setName(e.target.value)}
                  className="text-xs bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                  Initials
                </label>
                <Input
                  maxLength={3}
                  value={monogramLetters}
                  onChange={(e: any) => setMonogramLetters(e.target.value.toUpperCase())}
                  className="text-xs font-mono uppercase bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-center"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                Tagline (Optional)
              </label>
              <Input
                placeholder="e.g. Modern Platform Architecture"
                value={tagline}
                onChange={(e: any) => setTagline(e.target.value)}
                className="text-xs bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                  Font Family
                </label>
                <select
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                  <option value="Outfit">Outfit</option>
                  <option value="Space Grotesk">Space Grotesk</option>
                  <option value="Inter">Inter</option>
                  <option value="DM Sans">DM Sans</option>
                  <option value="JetBrains Mono">JetBrains Mono</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                  Letter Spacing ({letterSpacing}px)
                </label>
                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="range"
                    min="0"
                    max="3"
                    step="0.5"
                    value={letterSpacing}
                    onChange={(e) => setLetterSpacing(parseFloat(e.target.value))}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Live Logo Colours */}
          <div className="space-y-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Logo Colours
              </label>
              <button
                type="button"
                onClick={resetLogoColors}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
              >
                <RotateCcw size={11} />
                <span>Match Brand</span>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['primary', 'secondary', 'accent'] as const).map((k) => (
                <div
                  key={k}
                  className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-2"
                >
                  <input
                    type="color"
                    value={logoColors[k]}
                    onChange={(e) => setLogoColors((prev) => ({ ...prev, [k]: e.target.value }))}
                    className="w-6 h-6 rounded-md cursor-pointer border-0 p-0 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] capitalize text-zinc-500 leading-none">{k}</div>
                    <div className="text-[10px] font-mono text-zinc-700 dark:text-zinc-300 uppercase truncate mt-0.5">
                      {logoColors[k]}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Style Presets */}
          <div className="space-y-2 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block">
              Quick Presets
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PRESET_LOGO_STYLES.slice(0, 6).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className={cn(
                    'p-2 rounded-xl text-left border transition-all cursor-pointer',
                    markType === preset.markType
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  )}
                >
                  <span className="text-[11px] block truncate">{preset.name}</span>
                  <span className="text-[9px] text-zinc-500 dark:text-zinc-400 block truncate">{preset.category}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT PREVIEW STAGE (7 cols) */}
        <div className="lg:col-span-7 p-6 lg:p-8 overflow-y-auto custom-scrollbar bg-zinc-100/70 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:20px_20px] flex flex-col justify-between gap-6">
          <div className="space-y-6">
            {/* Light Surface Showcase */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  <Sun size={14} className="text-amber-500" />
                  <span>Light Surface Logo (Documents, Emails &amp; Light Headers)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleApplyDarkOnly}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-indigo-600 dark:text-indigo-400 hover:border-indigo-400 cursor-pointer"
                  >
                    Apply
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSvg(result.svgDark, `${safeFileSlug}-logo-light-bg.svg`)}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 inline-flex items-center gap-1 cursor-pointer"
                    title="Download SVG"
                  >
                    <Download size={11} />
                    SVG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPng(result.dataUrlDark, `${safeFileSlug}-logo-light-bg.png`)}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 inline-flex items-center gap-1 cursor-pointer"
                    title="Download PNG"
                  >
                    <ImageIcon size={11} />
                    PNG
                  </button>
                </div>
              </div>

              <div className="h-48 rounded-2xl bg-white border border-zinc-200 dark:border-zinc-700 p-8 flex items-center justify-center shadow-sm">
                <img
                  src={result.dataUrlDark}
                  alt={`${name} logo on light background`}
                  className="max-h-full max-w-xl object-contain"
                />
              </div>
            </div>

            {/* Dark Surface Showcase */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  <Moon size={14} className="text-indigo-500" />
                  <span>Dark Surface Logo (Dark Headers &amp; Portals)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleApplyLightOnly}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-indigo-600 dark:text-indigo-400 hover:border-indigo-400 cursor-pointer"
                  >
                    Apply
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSvg(result.svgLight, `${safeFileSlug}-logo-dark-bg.svg`)}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 inline-flex items-center gap-1 cursor-pointer"
                    title="Download SVG"
                  >
                    <Download size={11} />
                    SVG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPng(result.dataUrlLight, `${safeFileSlug}-logo-dark-bg.png`)}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 inline-flex items-center gap-1 cursor-pointer"
                    title="Download PNG"
                  >
                    <ImageIcon size={11} />
                    PNG
                  </button>
                </div>
              </div>

              <div className="h-48 rounded-2xl bg-zinc-950 border border-zinc-800 p-8 flex items-center justify-center shadow-sm">
                <img
                  src={result.dataUrlLight}
                  alt={`${name} logo on dark background`}
                  className="max-h-full max-w-xl object-contain"
                />
              </div>
            </div>

            {/* Real-World Context Row: App Tiles + Browser Tab + Navbar Mock */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  <Globe size={14} className="text-emerald-600 dark:text-emerald-400" />
                  <span>App Icons &amp; Browser Context</span>
                </div>
                <button
                  type="button"
                  onClick={handleApplyFaviconOnly}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium cursor-pointer"
                >
                  Apply Icon Only
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Dark App Tile */}
                <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 flex flex-col items-center justify-center gap-2.5">
                  <img
                    src={result.faviconDataUrl}
                    alt="Dark app tile"
                    className="w-12 h-12 rounded-xl object-contain"
                  />
                  <span className="text-[11px] text-zinc-400">Dark App Tile</span>
                </div>

                {/* Light App Tile */}
                <div className="p-4 rounded-2xl bg-white border border-zinc-200 dark:border-zinc-700 flex flex-col items-center justify-center gap-2.5">
                  <img
                    src={result.faviconDataUrl}
                    alt="Light app tile"
                    className="w-12 h-12 rounded-xl object-contain"
                  />
                  <span className="text-[11px] text-zinc-600">Light App Tile</span>
                </div>

                {/* Browser Tab Mock */}
                <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-center items-center gap-2.5">
                  <div className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-2 w-full max-w-[160px]">
                    <img src={result.faviconDataUrl} alt="Tab icon" className="w-4 h-4 shrink-0 object-contain" />
                    <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 truncate">{name}</span>
                  </div>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Browser Tab</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              Scales cleanly at any size (SVG) · Exportable at 3× Retina PNG
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="ghost" onClick={onClose} className="text-xs">
                Cancel
              </Button>
              <Button
                onClick={handleApplyAll}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2 rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Check size={14} />
                <span>Apply All Assets</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </AuroraModal>
  );
};
