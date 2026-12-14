import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  useParams,
  useNavigate,
  useLocation,
} from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Palette,
  Sparkles,
  Image as ImageIcon,
  Type,
  MessageSquare,
  Mail,
  Wand2,
  Globe,
  Star,
  FileText,
  BarChart3,
  Upload,
  X,
  Sun,
  Moon,
  Plus,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Linkedin,
  Lock,
  Download,
  Link2,
  RefreshCw,
  ArrowRightLeft,
  Settings2,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  SlidersHorizontal,
  Layers,
  Monitor,
  Smartphone,
  LayoutTemplate,
  LogIn,
  Share2,
  ChevronDown,
  Undo2,
  Redo2,
  ClipboardList,
  Check,
  Bot,
  Bell,
  AppWindow,
  FileSpreadsheet,
  ShieldCheck,
  Send,
} from 'lucide-react';
import { Button, Input } from '../../components/UI/Primitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../components/UI/AuroraModal';
import { BuilderTopBar } from '../../components/Builders/Common/BuilderTopBar';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
} from '../../components/Builders/Common/StudioArtifactDetailsModal';
import { useStudioLifecycle } from '../../hooks/useStudioLifecycle';
import { BuilderLoader } from '../../components/Builders/Common/BuilderLoader';
import { BuilderOverlayShell, useBuilderExit } from '../../components/Builders/Common/BuilderOverlayShell';
import { UnsavedChangesModal } from '../../components/Common/UnsavedChangesModal';
import { useBrandKits } from '../../hooks/useBrandKits';
import { useAuth } from '../../hooks/useAuth';
import { usePlatform } from '../../hooks/usePlatform';
import {
  BrandKitService,
  type BrandKit,
  type BrandUsageReport,
  type BrandTypeScale,
  type BrandTextRoleStyle,
} from '../../services/brandKitService';
import { LogoStudioModal } from '../../components/Modals/LogoStudioModal';
import { BrandExportModal } from '../../components/Modals/BrandExportModal';
import { CanvasZoomControl, ZOOM_PRESETS } from '../../components/Builder/CanvasZoomControl';
import { StudioAICopilotDrawer } from '../../components/Builders/Common/StudioAICopilotDrawer';
import { StudioDeviceFrame } from '../../components/Builders/Common/StudioDeviceFrame';
import { getSharedSocket } from '../../lib/socketClient';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

const GOOGLE_FONTS = [
  'Plus Jakarta Sans',
  'Inter',
  'DM Sans',
  'Outfit',
  'Poppins',
  'Space Grotesk',
  'Roboto',
  'Open Sans',
  'Montserrat',
];

const NEUTRAL_SURFACE_PRESETS: Record<
  'neutral' | 'slate' | 'stone',
  { label: string; background: string; surface: string; text: string; muted: string; border: string }
> = {
  neutral: {
    label: 'Pure Neutral',
    background: '#ffffff',
    surface: '#fafafa',
    text: '#18181b',
    muted: '#71717a',
    border: '#e4e4e7',
  },
  slate: {
    label: 'Cool Slate',
    background: '#ffffff',
    surface: '#f8fafc',
    text: '#0f172a',
    muted: '#64748b',
    border: '#e2e8f0',
  },
  stone: {
    label: 'Warm Stone',
    background: '#fffdfb',
    surface: '#f7f5f2',
    text: '#1c1917',
    muted: '#78716c',
    border: '#e7e5e4',
  },
};

type InspectorSection = 'identity' | 'colors' | 'assets' | 'typography' | 'layout' | 'voice' | 'email' | 'usage';
type CanvasView =
  | 'portal'
  | 'form'
  | 'login'
  | 'chat_widget'
  | 'workspace'
  | 'internal_form'
  | 'chart'
  | 'letterhead'
  | 'auto_email'
  | 'email'
  | 'sheet';

/** Generate a 9-step harmonious 50–900 tint/shade ramp from a base hex colour */
function generateTintRamp(hex: string): Array<{ step: string; hex: string }> {
  const clean = (hex || '#4f46e5').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);

  const mix = (target: number, weight: number) =>
    Math.round(target + (1 - weight) * 0).toString(16).padStart(2, '0');
  const blend = (cr: number, cg: number, cb: number, factor: number, towardWhite: boolean) => {
    const dest = towardWhite ? 255 : 10;
    const nr = Math.max(0, Math.min(255, Math.round(cr + (dest - cr) * factor)));
    const ng = Math.max(0, Math.min(255, Math.round(cg + (dest - cg) * factor)));
    const nb = Math.max(0, Math.min(255, Math.round(cb + (dest - cb) * factor)));
    return `#${mix(nr, 1)}${mix(ng, 1)}${mix(nb, 1)}`;
  };

  return [
    { step: '50', hex: blend(r, g, b, 0.92, true) },
    { step: '100', hex: blend(r, g, b, 0.82, true) },
    { step: '200', hex: blend(r, g, b, 0.65, true) },
    { step: '300', hex: blend(r, g, b, 0.42, true) },
    { step: '500', hex: `#${clean.toLowerCase()}` },
    { step: '600', hex: blend(r, g, b, 0.16, false) },
    { step: '700', hex: blend(r, g, b, 0.34, false) },
    { step: '800', hex: blend(r, g, b, 0.52, false) },
    { step: '900', hex: blend(r, g, b, 0.68, false) },
  ];
}

const DEFAULT_TYPE_SCALE: BrandTypeScale = {
  h1: { size: '28px', weight: 800, lineHeight: '1.2', letterSpacing: '-0.02em', transform: 'none' },
  h2: { size: '20px', weight: 700, lineHeight: '1.3', letterSpacing: '-0.01em', transform: 'none' },
  h3: { size: '15px', weight: 600, lineHeight: '1.4', letterSpacing: '0em', transform: 'none' },
  body: { size: '13px', weight: 400, lineHeight: '1.6', letterSpacing: '0em', transform: 'none' },
  label: { size: '11px', weight: 600, lineHeight: '1.3', letterSpacing: '0.04em', transform: 'uppercase' },
};

const DEFAULT_DARK_COLORS = {
  primary: '#6366f1',
  background: '#18181b',
  surface: '#09090b',
  text: '#fafafa',
  muted: '#a1a1aa',
  border: '#27272a',
};

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

function getContrastPair(fgHex: string, bgHex: string): { ratio: number; level: 'AAA' | 'AA' | 'Low' } {
  if (!hexToRgb(fgHex) || !hexToRgb(bgHex)) return { ratio: 0, level: 'Low' };
  const l1 = getRelativeLuminance(fgHex);
  const l2 = getRelativeLuminance(bgHex);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  const ratio = Number(((bright + 0.05) / (dark + 0.05)).toFixed(1));
  const level = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'Low';
  return { ratio, level };
}

function getReadableTextOn(bgHex: string): '#ffffff' | '#0f172a' {
  const whiteContrast = getContrastPair('#ffffff', bgHex).ratio;
  const darkContrast = getContrastPair('#0f172a', bgHex).ratio;
  return whiteContrast >= darkContrast ? '#ffffff' : '#0f172a';
}

/** Iteratively darken or lighten fgHex until it meets targetRatio against bgHex */
function nudgeHexForContrast(fgHex: string, bgHex: string, targetRatio = 4.5): string {
  const rgb = hexToRgb(fgHex);
  if (!rgb) return fgHex;
  const bgLum = getRelativeLuminance(bgHex);
  const darken = bgLum > 0.35;
  let [r, g, b] = rgb;

  for (let i = 0; i < 40; i++) {
    const candidate = `#${Math.round(r).toString(16).padStart(2, '0')}${Math.round(g).toString(16).padStart(2, '0')}${Math.round(b).toString(16).padStart(2, '0')}`;
    if (getContrastPair(candidate, bgHex).ratio >= targetRatio) {
      return candidate;
    }
    if (darken) {
      r = Math.max(0, r * 0.9);
      g = Math.max(0, g * 0.9);
      b = Math.max(0, b * 0.9);
    } else {
      r = Math.min(255, r + (255 - r) * 0.14);
      g = Math.min(255, g + (255 - g) * 0.14);
      b = Math.min(255, b + (255 - b) * 0.14);
    }
  }
  return darken ? '#0f172a' : '#f8fafc';
}

/** Compute WCAG 2.1 contrast ratio against white (#ffffff) for button/text readability */
function getContrastAgainstWhite(hex: string): { ratio: number; level: 'AAA' | 'AA' | 'Low' } {
  return getContrastPair(hex, '#ffffff');
}

function normalizeBrandDraft(raw: Partial<BrandKit>, fallbackTenantId = ''): BrandKit {
  const defaultColors = {
    primary: '#4f46e5',
    secondary: '#0ea5e9',
    accent: '#6366f1',
    background: '#ffffff',
    surface: '#f8fafc',
    text: '#0f172a',
    muted: '#64748b',
    border: '#e2e8f0',
    success: '#10b981',
    warning: '#f59e0b',
    danger: '#ef4444',
    info: '#0ea5e9',
    dark: { ...DEFAULT_DARK_COLORS },
    chartPalette: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'],
  };
  const defaultTypography = {
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'Inter',
    monoFont: 'JetBrains Mono',
    fontSizeScale: 'medium' as const,
    scale: {
      h1: { ...DEFAULT_TYPE_SCALE.h1 },
      h2: { ...DEFAULT_TYPE_SCALE.h2 },
      h3: { ...DEFAULT_TYPE_SCALE.h3 },
      body: { ...DEFAULT_TYPE_SCALE.body },
      label: { ...DEFAULT_TYPE_SCALE.label },
    },
  };
  const defaultStyling = {
    borderRadius: '12px',
    buttonStyle: 'rounded' as const,
    buttonFill: 'solid' as const,
    buttonUppercase: false,
    inputStyle: 'outlined' as const,
    badgeStyle: 'soft' as const,
    badgeShape: 'pill' as const,
    tableStriping: 'none' as const,
    tableHeaderStyle: 'tinted' as const,
    elevation: 'subtle' as const,
    borderWeight: 'subtle' as const,
    themeMode: 'light' as const,
    neutralPreset: 'slate' as const,
    headerLayout: 'top_right' as const,
    headerSurface: 'light' as const,
    navLinkStyle: 'underline' as const,
    loginLayout: 'split' as const,
    documentHeaderAlign: 'split' as const,
    documentFooterText: '',
    documentWatermarkText: '',
  };
  const defaultVoice = {
    tone: 'Professional & Approachable',
    boilerplate: 'Delivering clear, reliable workflows for your organisation.',
    tagline: 'Modern Platform Excellence',
    prohibitedWords: [] as string[],
    audiencePersona: '',
  };
  const defaultEmail = {
    signatureTemplate: 'standard',
    disclaimer: 'This email is confidential and intended solely for the recipient.',
    socialLinks: { website: '', linkedin: '' },
  };

  return {
    id: raw.id || 'new',
    tenantId: raw.tenantId || fallbackTenantId,
    name: raw.name || 'Untitled Brand',
    slug: raw.slug || 'untitled-brand',
    description: raw.description || '',
    isDefault: Boolean(raw.isDefault),
    assets: { ...(raw.assets || {}) },
    colors: {
      ...defaultColors,
      ...(raw.colors || {}),
      dark: { ...DEFAULT_DARK_COLORS, ...(raw.colors?.dark || {}) },
    },
    typography: {
      ...defaultTypography,
      ...(raw.typography || {}),
      scale: {
        h1: { ...DEFAULT_TYPE_SCALE.h1, ...(raw.typography?.scale?.h1 || {}) },
        h2: { ...DEFAULT_TYPE_SCALE.h2, ...(raw.typography?.scale?.h2 || {}) },
        h3: { ...DEFAULT_TYPE_SCALE.h3, ...(raw.typography?.scale?.h3 || {}) },
        body: { ...DEFAULT_TYPE_SCALE.body, ...(raw.typography?.scale?.body || {}) },
        label: { ...DEFAULT_TYPE_SCALE.label, ...(raw.typography?.scale?.label || {}) },
      },
    },
    styling: { ...defaultStyling, ...(raw.styling || {}) },
    voiceAndTone: { ...defaultVoice, ...(raw.voiceAndTone || {}) },
    emailDefaults: {
      ...defaultEmail,
      ...(raw.emailDefaults || {}),
      socialLinks: {
        ...defaultEmail.socialLinks,
        ...(raw.emailDefaults?.socialLinks || {}),
      },
    },
    metadata: raw.metadata || {},
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

export interface BrandStudioPageProps {
  /** When true, runs embedded inside Solution Studio without BuilderOverlayShell */
  draftMode?: boolean;
  initialDraft?: Partial<BrandKit>;
  onSaveDraft?: (name: string, content: Partial<BrandKit>) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  onOpenStandalone?: () => void;
}

export const BrandStudioPage: React.FC<BrandStudioPageProps> = ({
  draftMode = false,
  initialDraft,
  onSaveDraft,
  onDirtyChange,
  onOpenStandalone,
}) => {
  const { brandId } = useParams<{ brandId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, session, isSuperAdmin, currentRoleId } = useAuth();
  const { tenant } = usePlatform();
  const {
    brandKits,
    loading: kitsLoading,
    refetch,
    createBrandKit,
    updateBrandKit,
    setDefaultBrandKit,
  } = useBrandKits();

  const canManageBrands = useMemo(() => {
    if (draftMode) return true;
    const role = (currentRoleId || '').toLowerCase();
    return isSuperAdmin || role === 'admin' || role === 'superadmin' || role === 'tenant_admin' || role === 'owner' || role === '';
  }, [isSuperAdmin, currentRoleId, draftMode]);

  const [brand, setBrand] = useState<BrandKit | null>(() =>
    draftMode && initialDraft ? normalizeBrandDraft(initialDraft, tenant?.id) : null
  );
  const savedSnapshotRef = useRef<string>(
    draftMode && initialDraft ? JSON.stringify(normalizeBrandDraft(initialDraft, tenant?.id)) : ''
  );
  const hydratedKeyRef = useRef<string>('');

  // 3-Column Studio State (aligned with Module Studio)
  const [activeSection, setActiveSection] = useState<InspectorSection>('colors');
  const [activeCanvas, setActiveCanvas] = useState<CanvasView>('portal');
  const [previewSurface, setPreviewSurface] = useState<'light' | 'dark'>('light');
  const [viewportMode, setViewportMode] = useState<'desktop' | 'compact'>('desktop');
  const [canvasZoom, setCanvasZoom] = useState<number>(1);
  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  // Dropdown states (Preview View Switcher & Top Bar Brand Switcher)
  const [isPreviewMenuOpen, setIsPreviewMenuOpen] = useState(false);
  const [isBrandSwitcherOpen, setIsBrandSwitcherOpen] = useState(false);
  const [colorSurfaceTab, setColorSurfaceTab] = useState<'light' | 'dark'>('light');
  const [expandedTypeRole, setExpandedTypeRole] = useState<keyof BrandTypeScale | null>('h1');
  const previewMenuRef = useRef<HTMLDivElement>(null);
  const brandSwitcherRef = useRef<HTMLDivElement>(null);

  // Undo / Redo history stacks (matches Module Studio)
  const [historyPast, setHistoryPast] = useState<BrandKit[]>([]);
  const [historyFuture, setHistoryFuture] = useState<BrandKit[]>([]);
  const lastHistorySnapshotRef = useRef<string>('');
  const lastHistoryBrandRef = useRef<BrandKit | null>(null);
  const isUndoRedoingRef = useRef(false);

  // Close dropdown menus on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (previewMenuRef.current && !previewMenuRef.current.contains(e.target as Node)) {
        setIsPreviewMenuOpen(false);
      }
      if (brandSwitcherRef.current && !brandSwitcherRef.current.contains(e.target as Node)) {
        setIsBrandSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleFitCanvasZoom = useCallback(() => {
    const container = canvasScrollRef.current;
    if (!container) {
      setCanvasZoom(1);
      return;
    }
    const availableWidth = Math.max(320, container.clientWidth - 64);
    const targetWidth = activeCanvas === 'portal' && viewportMode === 'compact' ? 384 : 768;
    const fitted = Math.min(1, Math.max(0.5, Number((availableWidth / targetWidth).toFixed(2))));
    setCanvasZoom(fitted);
  }, [activeCanvas, viewportMode]);

  const handleCanvasWheelZoom = useCallback((e: React.WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setCanvasZoom((prev) => {
      if (e.deltaY < 0) {
        const next = ZOOM_PRESETS.find((p) => p > prev + 0.01);
        return next ?? ZOOM_PRESETS[ZOOM_PRESETS.length - 1];
      }
      const next = [...ZOOM_PRESETS].reverse().find((p) => p < prev - 0.01);
      return next ?? ZOOM_PRESETS[0];
    });
  }, []);

  const [isSaving, setIsSaving] = useState(false);
  const [isAICopilotOpen, setIsAICopilotOpen] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [isImportingUrl, setIsImportingUrl] = useState(false);
  const [isSyncingSignature, setIsSyncingSignature] = useState(false);
  const [usage, setUsage] = useState<BrandUsageReport | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [isReassigning, setIsReassigning] = useState(false);
  const [isLogoStudioOpen, setIsLogoStudioOpen] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [newAvoidWord, setNewAvoidWord] = useState('');

  // AI Voice Live Tester state
  const [voiceSampleInput, setVoiceSampleInput] = useState('We are leveraging synergy to deliver a disruptive, cheap solution ASAP.');
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [voiceTestResult, setVoiceTestResult] = useState<{
    rewritten: string;
    notes: string;
    flaggedWords: string[];
    usedFallback?: boolean;
  } | null>(null);

  // Hydrate standalone route or draft state once per route/brandId
  useEffect(() => {
    if (draftMode) {
      if (initialDraft && hydratedKeyRef.current !== 'draft') {
        const normalized = normalizeBrandDraft(initialDraft, tenant?.id);
        setBrand(normalized);
        if (normalized.styling?.themeMode === 'dark') setPreviewSurface('dark');
        savedSnapshotRef.current = JSON.stringify(normalized);
        hydratedKeyRef.current = 'draft';
      }
      return;
    }

    const draftBrand = (location.state as any)?.draftBrand;
    if (brandId === 'new' || draftBrand) {
      const key = `new:${draftBrand?.name || 'blank'}`;
      if (hydratedKeyRef.current !== key) {
        const normalized = normalizeBrandDraft(draftBrand || { id: 'new', name: 'New Brand' }, tenant?.id);
        setBrand(normalized);
        if (normalized.styling?.themeMode === 'dark') setPreviewSurface('dark');
        savedSnapshotRef.current = '';
        hydratedKeyRef.current = key;
      }
      return;
    }

    if (brandKits.length > 0) {
      const matched = brandKits.find((b) => b.id === brandId) || brandKits[0];
      if (matched && hydratedKeyRef.current !== matched.id) {
        const normalized = normalizeBrandDraft(matched, tenant?.id);
        setBrand(normalized);
        if (normalized.styling?.themeMode === 'dark') setPreviewSurface('dark');
        savedSnapshotRef.current = JSON.stringify(normalized);
        hydratedKeyRef.current = matched.id;
      }
    }
  }, [draftMode, initialDraft, brandId, brandKits, location.state, tenant?.id]);

  // Dirty state calculation
  const isDirty = useMemo(() => {
    if (!brand) return false;
    if (!savedSnapshotRef.current) return true;
    return JSON.stringify(brand) !== savedSnapshotRef.current;
  }, [brand]);

  // Debounced Undo / Redo snapshot capture (smoothly groups color-picker drags & typing)
  useEffect(() => {
    if (!brand) return;
    const serialized = JSON.stringify(brand);
    if (!lastHistorySnapshotRef.current) {
      lastHistorySnapshotRef.current = serialized;
      lastHistoryBrandRef.current = JSON.parse(serialized);
      return;
    }
    if (isUndoRedoingRef.current) {
      isUndoRedoingRef.current = false;
      lastHistorySnapshotRef.current = serialized;
      lastHistoryBrandRef.current = JSON.parse(serialized);
      return;
    }
    if (serialized === lastHistorySnapshotRef.current) return;

    const timer = window.setTimeout(() => {
      if (lastHistoryBrandRef.current) {
        const prev = lastHistoryBrandRef.current;
        setHistoryPast((p) => [...p.slice(-39), prev]);
        setHistoryFuture([]);
      }
      lastHistorySnapshotRef.current = serialized;
      lastHistoryBrandRef.current = JSON.parse(serialized);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [brand]);

  const handleUndo = useCallback(() => {
    if (!brand || historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    isUndoRedoingRef.current = true;
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [JSON.parse(JSON.stringify(brand)), ...f.slice(0, 39)]);
    setBrand(previous);
  }, [brand, historyPast]);

  const handleRedo = useCallback(() => {
    if (!brand || historyFuture.length === 0) return;
    const next = historyFuture[0];
    isUndoRedoingRef.current = true;
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p.slice(-39), JSON.parse(JSON.stringify(brand))]);
    setBrand(next);
  }, [brand, historyFuture]);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextField =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isTextField) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  const handleSwitchBrand = (targetId: string) => {
    setIsBrandSwitcherOpen(false);
    if (targetId === brand?.id) return;
    setHistoryPast([]);
    setHistoryFuture([]);
    lastHistorySnapshotRef.current = '';
    lastHistoryBrandRef.current = null;
    hydratedKeyRef.current = '';
    navigate(`/workspace/settings/builder/brand/${targetId}`);
  };

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Dynamically load selected Google Fonts inside Studio for accurate live preview
  useEffect(() => {
    if (!brand?.typography) return;
    const fonts = Array.from(
      new Set([brand.typography.headingFont, brand.typography.bodyFont].filter(Boolean))
    );
    if (fonts.length === 0) return;
    const query = fonts.map((f) => `family=${encodeURIComponent(f)}:wght@400;500;600;700;800`).join('&');
    let linkEl = document.getElementById('aurora-brand-studio-fonts') as HTMLLinkElement | null;
    if (!linkEl) {
      linkEl = document.createElement('link');
      linkEl.id = 'aurora-brand-studio-fonts';
      linkEl.rel = 'stylesheet';
      document.head.appendChild(linkEl);
    }
    linkEl.href = `https://fonts.googleapis.com/css2?${query}&display=swap`;
  }, [brand?.typography?.headingFont, brand?.typography?.bodyFont]);

  const isNewBrand = !draftMode && (brandId === 'new' || brand?.id === 'new' || !brand?.id);

  // Load Usage report when Usage section is opened for a saved brand
  const loadUsage = async (id: string) => {
    setLoadingUsage(true);
    try {
      const report = await BrandKitService.getUsage(id, session?.access_token, tenant?.id);
      setUsage(report);
    } catch {
      setUsage(null);
    } finally {
      setLoadingUsage(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'usage' && brand?.id && !isNewBrand && !draftMode) {
      loadUsage(brand.id);
    }
  }, [activeSection, brand?.id, isNewBrand, draftMode]);

  // Listen for 1-click "Apply to Brand" events from InlineBrandDesignCard in AI chat
  useEffect(() => {
    const handleApplyPatch = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      const patch = detail?.patch;
      if (!patch || !canManageBrands) return;
      detail.handled = true;

      setBrand((prev) => {
        if (!prev) return prev;
        const swatchColors: Record<string, string> = {};
        if (Array.isArray(patch.swatches)) {
          patch.swatches.forEach((sw: any) => {
            const key = String(sw.label || '').toLowerCase();
            if (key.includes('primary')) swatchColors.primary = sw.hex;
            else if (key.includes('secondary')) swatchColors.secondary = sw.hex;
            else if (key.includes('accent')) swatchColors.accent = sw.hex;
            else if (key.includes('background')) swatchColors.background = sw.hex;
            else if (key.includes('surface')) swatchColors.surface = sw.hex;
            else if (key.includes('text')) swatchColors.text = sw.hex;
            else if (key.includes('success')) swatchColors.success = sw.hex;
            else if (key.includes('warning')) swatchColors.warning = sw.hex;
            else if (key.includes('danger') || key.includes('error')) swatchColors.danger = sw.hex;
            else if (key.includes('info')) swatchColors.info = sw.hex;
          });
        }
        return {
          ...prev,
          colors: {
            ...prev.colors,
            ...swatchColors,
            ...(patch.colors || {}),
            dark: {
              ...(prev.colors.dark || {}),
              ...(patch.colors?.dark || {}),
            },
          },
          typography: patch.typography
            ? {
                ...prev.typography,
                ...patch.typography,
                scale: patch.typography.scale
                  ? { ...(prev.typography.scale || {}), ...patch.typography.scale }
                  : prev.typography.scale,
              }
            : prev.typography,
          styling: patch.styling ? { ...prev.styling, ...patch.styling } : prev.styling,
          voiceAndTone: patch.voiceAndTone
            ? { ...prev.voiceAndTone, ...patch.voiceAndTone }
            : prev.voiceAndTone,
        };
      });
      toast.success('Applied AI brand design to canvas. Click Save to persist or Ctrl+Z to undo.');
    };

    window.addEventListener('aurora:apply-brand-patch', handleApplyPatch);
    return () => window.removeEventListener('aurora:apply-brand-patch', handleApplyPatch);
  }, [canManageBrands]);

  // Live sync when Aurora AI updates this brand via create_or_update_brand
  useEffect(() => {
    const token = session?.access_token;
    if (draftMode || !token || !tenant?.id) return;
    const socket = getSharedSocket(token, tenant.id);
    if (!socket) return;
    const handleBrandUpdated = (payload: any) => {
      if (!payload?.brand) return;
      BrandKitService.invalidateCache(tenant.id);
      refetch(true);
      if (brand?.id && (payload.brandId === brand.id || payload.brand?.id === brand.id)) {
        const normalized = normalizeBrandDraft(payload.brand, tenant.id);
        setBrand(normalized);
        savedSnapshotRef.current = JSON.stringify(normalized);
        toast.success(`"${normalized.name}" updated by Aurora AI.`);
      }
    };
    socket.on('brand_updated', handleBrandUpdated);
    return () => {
      socket.off('brand_updated', handleBrandUpdated);
    };
  }, [session?.access_token, draftMode, brand?.id, tenant?.id, refetch]);

  const handleToggleAICopilot = useCallback(() => {
    setIsAICopilotOpen((prev) => {
      const next = !prev;
      if (next) setRightCollapsed(true);
      return next;
    });
  }, []);

  const brandAIContext = useMemo(
    () => ({
      domain: 'brand_studio',
      id: brand?.id || 'new',
      title: brand?.name || 'Untitled Brand',
      status: draftMode ? 'SOLUTION_DRAFT' : brand?.isDefault ? 'DEFAULT_BRAND' : 'EDITING',
      activeTab: activeSection,
      keyAttributes: brand
        ? {
            brandId: brand.id,
            brandName: brand.name,
            description: brand.description || '',
            isDefault: brand.isDefault,
            activeCanvas,
            primaryColor: brand.colors?.primary,
            secondaryColor: brand.colors?.secondary,
            accentColor: brand.colors?.accent,
            themeMode: brand.styling?.themeMode || 'light',
            headingFont: brand.typography?.headingFont,
            bodyFont: brand.typography?.bodyFont,
            borderRadius: brand.styling?.borderRadius,
            buttonStyle: brand.styling?.buttonStyle,
            buttonFill: brand.styling?.buttonFill,
            inputStyle: brand.styling?.inputStyle,
            headerLayout: brand.styling?.headerLayout,
            headerSurface: brand.styling?.headerSurface,
            tone: brand.voiceAndTone?.tone,
            tagline: brand.voiceAndTone?.tagline,
            prohibitedWords: (brand.voiceAndTone?.prohibitedWords || []).join(', '),
            brandLock: brand.metadata?.brandLock,
            instruction:
              'Use create_or_update_brand with id="' +
              brand.id +
              '" and name="' +
              brand.name +
              '" to apply edits directly to this Brand.',
          }
        : {},
    }),
    [brand, draftMode, activeSection, activeCanvas]
  );

  const selectSection = (section: InspectorSection) => {
    setActiveSection(section);
    setRightCollapsed(false);
    setIsAICopilotOpen(false);
    if (section === 'email' && activeCanvas !== 'email' && activeCanvas !== 'sheet') {
      setActiveCanvas('email');
    }
  };

  const brandDetailsGuard = useArtifactDetailsGuard('Brand', brand?.name || '');

  const handleSave = async (override?: StudioArtifactDetailsValues): Promise<boolean> => {
    if (!brand || !canManageBrands) return false;
    if (!override) {
      const ok = brandDetailsGuard.ensureNamed('saving', (vals) => {
        void handleSave(vals);
      });
      if (!ok) return false;
    }
    const brandToSave = override
      ? { ...brand, name: override.name, description: override.description }
      : brand;
    if (!brandToSave.name.trim()) {
      toast.error('Please enter a brand name before saving.');
      return false;
    }

    if (draftMode && onSaveDraft) {
      onSaveDraft(brandToSave.name.trim(), brandToSave);
      savedSnapshotRef.current = JSON.stringify(brandToSave);
      return true;
    }

    setIsSaving(true);
    try {
      if (isNewBrand) {
        const created = await createBrandKit(brandToSave);
        const normalized = normalizeBrandDraft(created, tenant?.id);
        setBrand(normalized);
        savedSnapshotRef.current = JSON.stringify(normalized);
        hydratedKeyRef.current = normalized.id;
        navigate(`/workspace/settings/builder/brand/${created.id}`, { replace: true });
      } else {
        const updated = await updateBrandKit(brandToSave.id, brandToSave);
        const normalized = normalizeBrandDraft(updated, tenant?.id);
        setBrand(normalized);
        savedSnapshotRef.current = JSON.stringify(normalized);
      }
      return true;
    } catch {
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleImportFromWebsite = async () => {
    if (!brand || !importUrl.trim()) {
      toast.error('Please enter a website URL.');
      return;
    }
    setIsImportingUrl(true);
    try {
      const imported = await BrandKitService.importFromUrl(importUrl.trim(), session?.access_token, tenant?.id);
      setBrand({
        ...brand,
        description: imported.description || brand.description,
        colors: {
          ...brand.colors,
          ...(imported.colors || {}),
        },
        assets: {
          ...brand.assets,
          ...(imported.assets?.logoLight ? { logoLight: imported.assets.logoLight } : {}),
          ...(imported.assets?.logoDark ? { logoDark: imported.assets.logoDark } : {}),
          ...(imported.assets?.favicon ? { favicon: imported.assets.favicon } : {}),
          ...(imported.assets?.socialOgImage ? { socialOgImage: imported.assets.socialOgImage } : {}),
        },
        emailDefaults: {
          ...brand.emailDefaults,
          socialLinks: {
            ...brand.emailDefaults?.socialLinks,
            ...(imported.emailDefaults?.socialLinks || {}),
          },
        },
      });
      setShowImportModal(false);
      setImportUrl('');
      toast.success(
        imported.detectedColorsCount > 0
          ? `Imported brand colours and assets from ${imported.name}.`
          : `Imported metadata and links from ${imported.name}.`
      );
    } catch (err: any) {
      toast.error(err.message || 'Unable to import from that website.');
    } finally {
      setIsImportingUrl(false);
    }
  };

  const handleSyncSignature = async () => {
    if (!brand || isNewBrand || draftMode) return;
    setIsSyncingSignature(true);
    try {
      if (isDirty) {
        const saved = await handleSave();
        if (!saved) return;
      }
      const res = await BrandKitService.syncInboxSignature(brand.id, session?.access_token, tenant?.id);
      toast.success(`Synced "${res.signature.name}" to Aurora Inbox.`);
      if (activeSection === 'usage') loadUsage(brand.id);
    } catch (err: any) {
      toast.error(err.message || 'Unable to sync email signature.');
    } finally {
      setIsSyncingSignature(false);
    }
  };

  const handleReassignSites = async () => {
    if (!brand || !reassignTargetId) return;
    setIsReassigning(true);
    try {
      const res = await BrandKitService.reassignSites(brand.id, reassignTargetId, session?.access_token, tenant?.id);
      toast.success(`Moved ${res.reassignedCount} ${res.reassignedCount === 1 ? 'site' : 'sites'} to "${res.targetBrandName}".`);
      setReassignTargetId('');
      await Promise.all([loadUsage(brand.id), refetch(true)]);
    } catch (err: any) {
      toast.error(err.message || 'Unable to reassign sites.');
    } finally {
      setIsReassigning(false);
    }
  };

  const handleAssetUpload = (
    field: 'logoLight' | 'logoDark' | 'favicon' | 'letterheadBanner' | 'socialOgImage' | 'watermark',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !brand) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image must be smaller than 2 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      setBrand((prev) =>
        prev ? { ...prev, assets: { ...prev.assets, [field]: dataUrl } } : prev
      );
      toast.success('Image uploaded.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddAvoidWord = () => {
    if (!brand) return;
    const words = newAvoidWord
      .split(',')
      .map((w) => w.trim())
      .filter(Boolean);
    if (words.length === 0) return;
    const existing = brand.voiceAndTone?.prohibitedWords || [];
    const merged = Array.from(new Set([...existing, ...words]));
    setBrand({
      ...brand,
      voiceAndTone: { ...brand.voiceAndTone, prohibitedWords: merged },
    });
    setNewAvoidWord('');
  };

  const handleRemoveAvoidWord = (word: string) => {
    if (!brand) return;
    const next = (brand.voiceAndTone?.prohibitedWords || []).filter((w) => w !== word);
    setBrand({
      ...brand,
      voiceAndTone: { ...brand.voiceAndTone, prohibitedWords: next },
    });
  };

  const handleTestBrandVoice = async () => {
    if (!brand || !voiceSampleInput.trim()) {
      toast.error('Enter a sample sentence to test your brand voice.');
      return;
    }
    setIsTestingVoice(true);
    try {
      const res = await BrandKitService.testBrandVoice(
        {
          sampleText: voiceSampleInput.trim(),
          brandName: brand.name,
          tone: brand.voiceAndTone?.tone,
          tagline: brand.voiceAndTone?.tagline,
          audiencePersona: brand.voiceAndTone?.audiencePersona,
          prohibitedWords: brand.voiceAndTone?.prohibitedWords,
        },
        session?.access_token,
        tenant?.id
      );
      setVoiceTestResult(res);
    } catch (err: any) {
      toast.error(err.message || 'Unable to test brand voice.');
    } finally {
      setIsTestingVoice(false);
    }
  };

  const performBack = () => navigate('/workspace/settings/brand-builder');
  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(performBack);
  const requestExit = () => {
    if (isDirty && canManageBrands) {
      setShowUnsavedConfirm(true);
    } else {
      triggerExit(performBack);
    }
  };

  // Must run unconditionally before any early return to satisfy React Rules of Hooks
  const lifecycle = useStudioLifecycle({
    studioType: 'brand',
    artifactId: brand?.id || brandId || null,
    artifactName: brand?.name || 'Untitled Brand',
    isDirty,
    readOnly: draftMode || !canManageBrands,
    getSnapshot: () => brand,
    onApplySnapshot: (snap: any) => {
      if (snap) setBrand(snap);
    },
    onPersistDraft: async () => {
      await handleSave();
    },
  });

  if ((!draftMode && kitsLoading) || !brand) {
    if (draftMode) {
      return <BuilderLoader label="Loading Brand Studio..." icon={Palette} />;
    }
    return (
      <BuilderOverlayShell
        isOpen={isVisible}
        onBackdropClick={() => triggerExit(performBack)}
        onEscape={() => triggerExit(performBack)}
        onExitComplete={handleExitComplete}
      >
        <BuilderLoader label="Loading Brand Studio..." icon={Palette} />
      </BuilderOverlayShell>
    );
  }

  const colors = brand.colors;
  const assets = brand.assets || {};
  const typography = brand.typography;
  const styling = brand.styling;
  const voice = brand.voiceAndTone || {};
  const email = brand.emailDefaults || {};

  const primaryContrast = getContrastAgainstWhite(colors.primary);
  const secondaryContrast = getContrastAgainstWhite(colors.secondary);
  const accentContrast = getContrastAgainstWhite(colors.accent);

  const cardRadius = styling.borderRadius || '12px';
  const buttonRadiusStyle =
    styling.buttonStyle === 'pill'
      ? '9999px'
      : styling.buttonStyle === 'square'
      ? '2px'
      : '10px';

  const elevationClass =
    styling.elevation === 'flat'
      ? 'shadow-none'
      : styling.elevation === 'elevated'
      ? 'shadow-2xl'
      : 'shadow-md';

  const cardElevationClass =
    styling.elevation === 'flat'
      ? 'shadow-none'
      : styling.elevation === 'elevated'
      ? 'shadow-lg'
      : 'shadow-xs';

  const borderWidthStyle = styling.borderWeight === 'defined' ? '2px' : '1px';

  const darkColors = { ...DEFAULT_DARK_COLORS, ...(colors.dark || {}) };
  const typeScale: BrandTypeScale = {
    h1: { ...DEFAULT_TYPE_SCALE.h1, ...(typography.scale?.h1 || {}) },
    h2: { ...DEFAULT_TYPE_SCALE.h2, ...(typography.scale?.h2 || {}) },
    h3: { ...DEFAULT_TYPE_SCALE.h3, ...(typography.scale?.h3 || {}) },
    body: { ...DEFAULT_TYPE_SCALE.body, ...(typography.scale?.body || {}) },
    label: { ...DEFAULT_TYPE_SCALE.label, ...(typography.scale?.label || {}) },
  };

  const getTextRoleStyle = (role: keyof BrandTypeScale): React.CSSProperties => {
    const r = typeScale[role];
    const isHeading = role === 'h1' || role === 'h2' || role === 'h3';
    return {
      fontFamily: isHeading ? typography.headingFont : typography.bodyFont,
      fontSize: r.size,
      fontWeight: r.weight,
      lineHeight: r.lineHeight,
      letterSpacing: r.letterSpacing,
      textTransform: r.transform || 'none',
    };
  };

  const getBadgeStyle = (hex: string): React.CSSProperties => {
    const style = styling.badgeStyle || 'soft';
    const radius = styling.badgeShape === 'rounded' ? '6px' : '9999px';
    if (style === 'solid') {
      return {
        backgroundColor: hex,
        color: getReadableTextOn(hex),
        borderRadius: radius,
        border: `1px solid ${hex}`,
      };
    }
    if (style === 'outline') {
      return {
        backgroundColor: 'transparent',
        color: hex,
        borderRadius: radius,
        border: `1.5px solid ${hex}`,
      };
    }
    return {
      backgroundColor: `${hex}1c`,
      color: hex,
      borderRadius: radius,
      border: '1px solid transparent',
    };
  };

  const getPrimaryBtnStyle = (): React.CSSProperties => {
    const activePrimary = isPreviewDark ? darkColors.primary || colors.primary : colors.primary;
    const fill = styling.buttonFill || 'solid';
    const textTransform = styling.buttonUppercase ? ('uppercase' as const) : ('none' as const);
    const letterSpacing = styling.buttonUppercase ? '0.05em' : undefined;
    if (fill === 'soft') {
      return {
        backgroundColor: `${activePrimary}1a`,
        color: activePrimary,
        borderRadius: buttonRadiusStyle,
        border: `1px solid ${activePrimary}40`,
        textTransform,
        letterSpacing,
      };
    }
    if (fill === 'outline') {
      return {
        backgroundColor: 'transparent',
        color: activePrimary,
        borderRadius: buttonRadiusStyle,
        border: `1.5px solid ${activePrimary}`,
        textTransform,
        letterSpacing,
      };
    }
    return {
      backgroundColor: activePrimary,
      color: getReadableTextOn(activePrimary),
      borderRadius: buttonRadiusStyle,
      border: '1px solid transparent',
      textTransform,
      letterSpacing,
    };
  };

  const getPreviewInputClass = (dark: boolean) => {
    const style = styling.inputStyle || 'outlined';
    if (style === 'filled') {
      return cn(
        'w-full px-3 py-2 text-xs outline-none transition-all',
        dark ? 'bg-zinc-800 text-white border border-transparent' : 'bg-zinc-100 text-zinc-900 border border-transparent'
      );
    }
    if (style === 'underlined') {
      return cn(
        'w-full px-1 py-2 text-xs bg-transparent border-0 border-b-2 outline-none transition-all rounded-none',
        dark ? 'border-zinc-700 text-white' : 'border-zinc-300 text-zinc-900'
      );
    }
    return cn(
      'w-full px-3 py-2 text-xs outline-none transition-all',
      dark ? 'bg-zinc-950 text-white border border-zinc-700' : 'bg-white text-zinc-900 border border-zinc-300'
    );
  };

  const density =
    typography.fontSizeScale === 'compact'
      ? {
          heroPad: 'px-6 py-6',
          sectionPad: 'p-4',
          cardPad: 'p-3',
          gap: 'gap-3',
          h1: 'text-lg',
          h2: 'text-base',
          body: 'text-[11px] leading-snug',
          btn: 'px-3 py-1.5 text-[11px]',
          badge: 'px-2 py-0.5 text-[10px]',
        }
      : typography.fontSizeScale === 'spacious'
      ? {
          heroPad: 'px-10 py-14',
          sectionPad: 'p-8',
          cardPad: 'p-6',
          gap: 'gap-5',
          h1: 'text-3xl',
          h2: 'text-xl',
          body: 'text-sm leading-relaxed',
          btn: 'px-5 py-2.5 text-sm',
          badge: 'px-3.5 py-1.5 text-xs',
        }
      : {
          heroPad: 'px-8 py-10',
          sectionPad: 'p-6',
          cardPad: 'p-4',
          gap: 'gap-4',
          h1: 'text-2xl',
          h2: 'text-lg',
          body: 'text-xs leading-relaxed',
          btn: 'px-4 py-2 text-xs',
          badge: 'px-3 py-1 text-[11px]',
        };

  const isPreviewDark = previewSurface === 'dark';
  const surfaceBg = isPreviewDark ? darkColors.background || '#18181b' : colors.background || '#ffffff';
  const surfaceCardBg = isPreviewDark ? darkColors.surface || '#09090b' : colors.surface || '#f8fafc';
  const surfaceText = isPreviewDark ? darkColors.text || '#fafafa' : colors.text || '#0f172a';
  const surfaceMuted = isPreviewDark ? darkColors.muted || '#a1a1aa' : colors.muted || '#64748b';
  const surfaceBorder = isPreviewDark ? darkColors.border || '#27272a' : colors.border || '#e2e8f0';

  const bodyBgContrast = getContrastPair(colors.text || '#0f172a', colors.background || '#ffffff');
  const mutedSurfaceContrast = getContrastPair(colors.muted || '#64748b', colors.surface || '#f8fafc');
  const darkBodyBgContrast = getContrastPair(darkColors.text || '#fafafa', darkColors.background || '#18181b');

  const senderDisplayName =
    (user as any)?.user_metadata?.full_name ||
    (user as any)?.name ||
    user?.email?.split('@')[0] ||
    'Alex Morgan';
  const senderInitials = senderDisplayName
    .split(' ')
    .map((p: string) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const primaryTintRamp = generateTintRamp(colors.primary);
  const brandLock = (brand.metadata?.brandLock || {}) as { lockColors?: boolean; lockFonts?: boolean };

  const canvasTabs: Array<{
    id: CanvasView;
    label: string;
    description: string;
    icon: React.ComponentType<any>;
    group: 'External' | 'Internal' | 'Communications' | 'Overview';
  }> = [
    { id: 'portal', label: 'Portal', description: 'Customer site header, hero & cards', icon: Globe, group: 'External' },
    { id: 'form', label: 'Public Form', description: 'External intake, validation & CTA', icon: ClipboardList, group: 'External' },
    { id: 'login', label: 'Sign-In Screen', description: 'Split or centered login page', icon: LogIn, group: 'External' },
    { id: 'chat_widget', label: 'AI Chat Widget', description: 'Embedded Service Desk AI assistant', icon: Bot, group: 'External' },
    { id: 'workspace', label: 'Workspace Shell', description: 'Aurora navbar, sidebar & data table', icon: AppWindow, group: 'Internal' },
    { id: 'internal_form', label: 'Internal Record Form', description: 'Module record header, status & fields', icon: FileSpreadsheet, group: 'Internal' },
    { id: 'chart', label: 'Dashboard', description: 'KPI cards & 6-series chart palette', icon: BarChart3, group: 'Internal' },
    { id: 'letterhead', label: 'Document & PDF', description: 'Letterhead, watermark & footer', icon: FileText, group: 'Communications' },
    { id: 'auto_email', label: 'Automated Email', description: 'Workflow notification & action CTA', icon: Bell, group: 'Communications' },
    { id: 'email', label: 'Email Signature', description: 'Outgoing signature & legal notice', icon: Mail, group: 'Communications' },
    { id: 'sheet', label: 'Brand Sheet', description: 'Swatches, controls & share card', icon: LayoutGrid, group: 'Overview' },
  ];
  const activeCanvasMeta = canvasTabs.find((t) => t.id === activeCanvas) || canvasTabs[0];

  const sectionItems: Array<{
    id: InspectorSection;
    label: string;
    subtitle: string;
    icon: React.ComponentType<any>;
    group: 'Design' | 'Content' | 'Governance';
  }> = [
    { id: 'identity', label: 'Identity', subtitle: 'Name, theme & default', icon: Layers, group: 'Design' },
    { id: 'colors', label: 'Colours', subtitle: 'Brand, surface & status', icon: Palette, group: 'Design' },
    { id: 'assets', label: 'Logos & Media', subtitle: 'Logos, banner & OG', icon: ImageIcon, group: 'Design' },
    { id: 'typography', label: 'Typography & UI', subtitle: typography.headingFont, icon: Type, group: 'Design' },
    { id: 'layout', label: 'Layout & Docs', subtitle: 'Headers, login & PDF', icon: LayoutTemplate, group: 'Design' },
    { id: 'voice', label: 'Voice & Tone', subtitle: 'AI writing rules', icon: MessageSquare, group: 'Content' },
    { id: 'email', label: 'Email & Links', subtitle: 'Signatures & URLs', icon: Mail, group: 'Content' },
    ...(!draftMode && !isNewBrand
      ? [{ id: 'usage' as const, label: 'Where Used', subtitle: 'Sites & signatures', icon: Link2, group: 'Governance' as const }]
      : []),
  ];

  const activeSectionMeta = sectionItems.find((s) => s.id === activeSection) || sectionItems[1];

  // Portal header surface resolver
  const headerSurfaceMode = styling.headerSurface || (isPreviewDark ? 'dark' : 'light');
  const portalHeaderStyle: React.CSSProperties =
    headerSurfaceMode === 'primary'
      ? { backgroundColor: colors.primary, color: '#ffffff', borderColor: `${colors.primary}` }
      : headerSurfaceMode === 'dark'
      ? { backgroundColor: '#09090b', color: '#ffffff', borderColor: '#27272a' }
      : { backgroundColor: surfaceBg, color: surfaceText, borderColor: surfaceBorder };
  const isHeaderDarkBg = headerSurfaceMode === 'primary' || headerSurfaceMode === 'dark';

  const navLinkClass = (active: boolean) => {
    const style = styling.navLinkStyle || 'underline';
    if (style === 'pill') {
      return cn(
        'px-2.5 py-1 rounded-full text-xs font-medium transition-colors',
        active
          ? isHeaderDarkBg
            ? 'bg-white/20 text-white'
            : 'bg-indigo-50 text-indigo-700'
          : isHeaderDarkBg
          ? 'text-white/75'
          : 'text-zinc-600'
      );
    }
    if (style === 'underline') {
      return cn(
        'pb-0.5 text-xs font-medium border-b-2 transition-colors',
        active
          ? isHeaderDarkBg
            ? 'border-white text-white'
            : 'border-current font-semibold'
          : 'border-transparent opacity-75'
      );
    }
    return cn('text-xs font-medium', active ? 'font-semibold' : 'opacity-70');
  };

  const studioContent = (
    <div className="h-full w-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 select-none">
      {/* Unified Google-Style 48px Studio Top Bar (Exact Module Studio Pattern) */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Brand Studio'}
        lifecycle={draftMode ? undefined : lifecycle}
        builderIconNode={
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center border border-zinc-200 dark:border-zinc-700 shadow-xs shrink-0"
            style={{ backgroundColor: colors.primary }}
          >
            <Palette className="w-3.5 h-3.5 text-white" />
          </div>
        }
        artifactDetails={{
          artifactType: 'Brand',
          name: brand.name || '',
          description: brand.description || '',
          placeholder: 'Untitled Brand',
          readOnly: !canManageBrands,
          promptOnLaunch: isNewBrand && !draftMode,
          onCancelCreate: () => triggerExit(performBack),
          onUpdate: ({ name: nextName, description: nextDesc }) =>
            setBrand({ ...brand, name: nextName, description: nextDesc }),
          externalOpen: brandDetailsGuard.isGuardOpen,
          externalPromptMessage: brandDetailsGuard.guardPromptMessage,
          onExternalConfirm: brandDetailsGuard.handleGuardConfirm,
          onExternalClose: brandDetailsGuard.handleGuardClose,
        }}
        isDirty={isDirty && canManageBrands}
        leftExtra={
          <div className="flex items-center gap-1.5 shrink-0">
            {!draftMode && brandKits.length > 1 && (
              <div className="relative" ref={brandSwitcherRef}>
                <button
                  type="button"
                  onClick={() => setIsBrandSwitcherOpen((v) => !v)}
                  title="Switch brand"
                  className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                >
                  <ChevronDown size={13} className={cn('transition-transform', isBrandSwitcherOpen && 'rotate-180')} />
                </button>
                {isBrandSwitcherOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl py-1.5 z-50">
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Switch Brand ({brandKits.length})
                    </div>
                    <div className="max-h-64 overflow-y-auto custom-scrollbar">
                      {brandKits.map((b) => {
                        const isCurrent = b.id === brand.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => handleSwitchBrand(b.id)}
                            className={cn(
                              'w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer',
                              isCurrent
                                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full shrink-0 ring-1 ring-black/10"
                                style={{ backgroundColor: b.colors?.primary || '#4f46e5' }}
                              />
                              <span className="truncate">{b.name}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {b.isDefault && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400">
                                  Default
                                </span>
                              )}
                              {isCurrent && <Check size={12} className="text-indigo-600 dark:text-indigo-400" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
            {brand.isDefault && !draftMode && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                <Star className="w-3 h-3 fill-current" /> Default
              </span>
            )}
            {!canManageBrands && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                <Lock className="w-2.5 h-2.5" /> View only
              </span>
            )}
          </div>
        }
        right={
          <>
            {draftMode && onOpenStandalone && (
              <button
                type="button"
                onClick={onOpenStandalone}
                className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <span>Standalone</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              title="Export Brand Tokens & Guidelines"
              className="h-8 inline-flex items-center gap-1.5 px-2 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">Export</span>
            </button>

            {canManageBrands && (
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                title="Import colours and logo from a website"
                className="h-8 inline-flex items-center gap-1.5 px-2 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline">Import URL</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleAICopilot}
              title="AI Assistant"
              className={cn(
                'h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                isAICopilotOpen
                  ? 'bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-300/60 dark:ring-indigo-500/40'
                  : 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25'
              )}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">AI Assistant</span>
            </button>
          </>
        }
        onSave={canManageBrands ? () => handleSave() : undefined}
        isSaving={isSaving}
        onClose={draftMode ? undefined : requestExit}
      />

      {/* 3-COLUMN STUDIO WORKSPACE (Left Rail | Center Live Canvas | Right Inspector) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* ── COLUMN 1: LEFT NAVIGATION RAIL (248px) ── */}
        <motion.aside
          initial={false}
          animate={{
            width: leftCollapsed ? 0 : 248,
            opacity: leftCollapsed ? 0 : 1,
          }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className={cn(
            'hidden md:flex flex-shrink-0 bg-white dark:bg-zinc-900 flex-col overflow-hidden',
            !leftCollapsed && 'border-r border-zinc-200 dark:border-zinc-800'
          )}
        >
          {/* Left Panel Header */}
          <div className="h-11 px-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                Brand Elements
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLeftCollapsed(true)}
              className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Collapse sidebar"
            >
              <ChevronLeft size={14} />
            </button>
          </div>

          {/* Section List (Quick Themes removed) */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-4 custom-scrollbar">
            {(['Design', 'Content', 'Governance'] as const).map((group) => {
              const items = sectionItems.filter((item) => item.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group} className="space-y-1">
                  <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    {group}
                  </div>
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectSection(item.id)}
                        className={cn(
                          'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all cursor-pointer group',
                          isActive
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60'
                        )}
                      >
                        <div
                          className={cn(
                            'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors',
                            isActive
                              ? 'bg-white dark:bg-zinc-900 border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                              : 'bg-zinc-50 dark:bg-zinc-800/80 border-zinc-200/80 dark:border-zinc-700/60 text-zinc-500 dark:text-zinc-400'
                          )}
                        >
                          <Icon size={13} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium truncate">{item.label}</div>
                          <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                            {item.subtitle}
                          </div>
                        </div>
                        {item.id === 'colors' && (
                          <div className="flex items-center -space-x-1 shrink-0">
                            <span className="w-2.5 h-2.5 rounded-full ring-1 ring-white dark:ring-zinc-900" style={{ backgroundColor: colors.primary }} />
                            <span className="w-2.5 h-2.5 rounded-full ring-1 ring-white dark:ring-zinc-900" style={{ backgroundColor: colors.secondary }} />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </motion.aside>

        {/* ── COLUMN 2: CENTER LIVE CANVAS ── */}
        <main className="flex-1 flex flex-col min-w-0 bg-zinc-100/70 dark:bg-zinc-950 overflow-hidden">
          {/* Canvas Sub-Toolbar (h-11) */}
          <div className="h-11 px-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xs flex items-center justify-between gap-2 shrink-0 relative z-30">
            <div className="flex items-center gap-2 min-w-0">
              {leftCollapsed && (
                <button
                  type="button"
                  onClick={() => setLeftCollapsed(false)}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Show Brand Elements"
                >
                  <ChevronRight size={14} />
                </button>
              )}

              {/* Preview View Dropdown Switcher */}
              <div className="relative" ref={previewMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsPreviewMenuOpen((v) => !v)}
                  className="h-8 inline-flex items-center gap-2 px-2.5 rounded-lg bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/70 border border-zinc-200/80 dark:border-zinc-700/80 text-xs font-medium text-zinc-800 dark:text-zinc-100 transition-colors cursor-pointer"
                >
                  <activeCanvasMeta.icon size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>{activeCanvasMeta.label}</span>
                  <ChevronDown size={13} className={cn('text-zinc-400 transition-transform', isPreviewMenuOpen && 'rotate-180')} />
                </button>

                {isPreviewMenuOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-72 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl py-1.5 z-40 max-h-[70vh] overflow-y-auto custom-scrollbar">
                    {(['External', 'Internal', 'Communications', 'Overview'] as const).map((group, gIdx) => {
                      const groupItems = canvasTabs.filter((t) => t.group === group);
                      return (
                        <div key={group} className={cn(gIdx > 0 && 'mt-1 pt-1 border-t border-zinc-100 dark:border-zinc-800')}>
                          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            {group}
                          </div>
                          {groupItems.map((tab) => {
                            const Icon = tab.icon;
                            const isSelected = activeCanvas === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                  setActiveCanvas(tab.id);
                                  setIsPreviewMenuOpen(false);
                                }}
                                className={cn(
                                  'w-full px-3 py-1.5 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer',
                                  isSelected
                                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                                )}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <Icon size={14} className={isSelected ? 'text-indigo-600 dark:text-indigo-400 shrink-0' : 'text-zinc-400 shrink-0'} />
                                  <div className="min-w-0">
                                    <div className="text-xs font-medium truncate">{tab.label}</div>
                                    <div className="text-[10px] text-zinc-400 truncate">{tab.description}</div>
                                  </div>
                                </div>
                                {isSelected && <Check size={12} className="text-indigo-600 dark:text-indigo-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Undo / Redo (matches Module Studio) */}
              {canManageBrands && (
                <div className="hidden sm:flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-950 p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={historyPast.length === 0}
                    title="Undo (Ctrl+Z)"
                    className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <Undo2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={historyFuture.length === 0}
                    title="Redo (Ctrl+Y)"
                    className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <Redo2 size={13} />
                  </button>
                </div>
              )}

              {/* Canvas Zoom Control (matches Module Studio) */}
              <CanvasZoomControl
                zoom={canvasZoom}
                onChange={setCanvasZoom}
                onFit={handleFitCanvasZoom}
              />

              {/* Viewport Toggle for Portal */}
              {activeCanvas === 'portal' && (
                <div className="hidden sm:flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-950 p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setViewportMode('desktop')}
                    title="Desktop view"
                    className={cn(
                      'p-1 rounded-md transition-colors cursor-pointer',
                      viewportMode === 'desktop'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                    )}
                  >
                    <Monitor size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportMode('compact')}
                    title="Mobile view"
                    className={cn(
                      'p-1 rounded-md transition-colors cursor-pointer',
                      viewportMode === 'compact'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                    )}
                  >
                    <Smartphone size={13} />
                  </button>
                </div>
              )}

              {/* Light / Dark Preview Surface Toggle */}
              {activeCanvas !== 'letterhead' && (
                <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-950 p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setPreviewSurface('light')}
                    title="Light surface"
                    className={cn(
                      'p-1 rounded-md transition-colors cursor-pointer',
                      !isPreviewDark
                        ? 'bg-white dark:bg-zinc-800 text-amber-500 shadow-xs'
                        : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                    )}
                  >
                    <Sun size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSurface('dark')}
                    title="Dark surface"
                    className={cn(
                      'p-1 rounded-md transition-colors cursor-pointer',
                      isPreviewDark
                        ? 'bg-white dark:bg-zinc-800 text-indigo-400 shadow-xs'
                        : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                    )}
                  >
                    <Moon size={13} />
                  </button>
                </div>
              )}

              {rightCollapsed && (
                <button
                  type="button"
                  onClick={() => {
                    setRightCollapsed(false);
                    setIsAICopilotOpen(false);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 transition-colors cursor-pointer"
                  title="Show Properties"
                >
                  <Settings2 size={13} />
                  <span className="hidden sm:inline">Properties</span>
                </button>
              )}
            </div>
          </div>

          {/* Spacious Dotted Studio Canvas */}
          <div
            ref={canvasScrollRef}
            onWheel={handleCanvasWheelZoom}
            className="flex-1 overflow-y-auto p-6 lg:p-8 flex items-start justify-center custom-scrollbar bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:20px_20px]"
          >
            <div
              className="w-full flex justify-center my-auto transition-transform"
              style={canvasZoom !== 1 ? ({ zoom: canvasZoom } as React.CSSProperties) : undefined}
            >
              {/* 1. PORTAL PREVIEW */}
              {activeCanvas === 'portal' && (
                <StudioDeviceFrame
                  viewport={viewportMode === 'compact' ? 'mobile' : 'desktop'}
                  mode="preview"
                  desktopClassName="max-w-3xl"
                  className="space-y-3"
                >
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    'w-full overflow-hidden transition-all',
                    elevationClass
                  )}
                  style={{
                    fontFamily: typography.bodyFont || 'sans-serif',
                    borderRadius: cardRadius,
                    backgroundColor: surfaceBg,
                    color: surfaceText,
                    border: `${borderWidthStyle} solid ${surfaceBorder}`,
                  }}
                >
                  {/* Browser Frame */}
                  <div
                    className="px-4 py-2.5 border-b flex items-center gap-2"
                    style={{ backgroundColor: surfaceCardBg, borderColor: surfaceBorder }}
                  >
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-full bg-red-400" />
                      <div className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <div className="h-2.5 w-2.5 rounded-full bg-green-400" />
                    </div>
                    <div
                      className="flex-1 max-w-sm mx-auto px-3 py-0.5 rounded-md text-[10px] font-mono truncate text-center"
                      style={{ backgroundColor: surfaceBg, color: surfaceMuted, border: `1px solid ${surfaceBorder}` }}
                    >
                      {email.socialLinks?.website || `https://${(tenant as any)?.subdomain || 'portal'}.aurora.platform`}
                    </div>
                  </div>

                  {/* Portal Header (respects headerLayout, headerSurface, navLinkStyle) */}
                  <div
                    onClick={() => selectSection('layout')}
                    title="Click to edit Header Layout & Surface"
                    className={cn(
                      'px-6 py-4 border-b cursor-pointer transition-all',
                      styling.headerLayout === 'centered'
                        ? 'flex flex-col items-center gap-3 text-center'
                        : 'flex items-center justify-between gap-4'
                    )}
                    style={portalHeaderStyle}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {(isHeaderDarkBg ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight) ? (
                        <img
                          src={isHeaderDarkBg ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight}
                          alt="Brand logo"
                          className="h-7 object-contain shrink-0"
                        />
                      ) : (
                        <div
                          className="h-7 w-7 flex items-center justify-center font-bold text-xs shrink-0"
                          style={{
                            backgroundColor: headerSurfaceMode === 'primary' ? 'rgba(255,255,255,0.2)' : colors.primary,
                            color: '#ffffff',
                            borderRadius: buttonRadiusStyle,
                          }}
                        >
                          {brand.name.substring(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="font-bold text-sm truncate" style={{ fontFamily: typography.headingFont }}>
                        {brand.name}
                      </span>
                    </div>

                    {viewportMode === 'desktop' && styling.headerLayout !== 'minimal' && (
                      <div className="flex items-center gap-4 shrink-0">
                        <span
                          className={navLinkClass(true)}
                          style={!isHeaderDarkBg && styling.navLinkStyle !== 'pill' ? { color: colors.primary } : undefined}
                        >
                          Home
                        </span>
                        <span className={navLinkClass(false)}>Services</span>
                        <span className={navLinkClass(false)}>Knowledge</span>
                        <button
                          type="button"
                          className={cn('font-semibold shadow-xs transition-all', density.btn)}
                          style={
                            headerSurfaceMode === 'primary'
                              ? { backgroundColor: '#ffffff', color: colors.primary, borderRadius: buttonRadiusStyle }
                              : getPrimaryBtnStyle()
                          }
                        >
                          Sign In
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Hero Band */}
                  <div
                    onClick={() => selectSection('voice')}
                    title="Click to edit Voice & Tone"
                    className={cn('text-center relative overflow-hidden cursor-pointer transition-all', density.heroPad)}
                    style={{
                      background:
                        styling.headerLayout === 'full_banner'
                          ? `linear-gradient(135deg, ${colors.primary}, ${colors.secondary})`
                          : `linear-gradient(135deg, ${colors.primary}16, ${colors.secondary}14)`,
                      color: styling.headerLayout === 'full_banner' ? '#ffffff' : surfaceText,
                    }}
                  >
                    <span
                      className={cn('inline-block font-semibold mb-3 transition-all', density.badge)}
                      style={
                        styling.headerLayout === 'full_banner'
                          ? { backgroundColor: 'rgba(255,255,255,0.2)', color: '#ffffff', borderRadius: buttonRadiusStyle }
                          : { backgroundColor: `${colors.accent}22`, color: colors.accent, borderRadius: buttonRadiusStyle }
                      }
                    >
                      {voice.tagline || 'Official Portal'}
                    </span>

                    <h2
                      className="tracking-tight transition-all"
                      style={getTextRoleStyle('h1')}
                    >
                      Welcome to {brand.name}
                    </h2>
                    <p
                      className="mt-2.5 max-w-md mx-auto transition-all"
                      style={{
                        ...getTextRoleStyle('body'),
                        color: styling.headerLayout === 'full_banner' ? 'rgba(255,255,255,0.85)' : surfaceMuted,
                      }}
                    >
                      {voice.boilerplate || 'Delivering clear, reliable workflows for your organisation.'}
                    </p>

                    {/* Quick Search Input (reflects inputStyle live!) */}
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        selectSection('typography');
                      }}
                      className="max-w-sm mx-auto mt-5 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        readOnly
                        placeholder="Search services, guides, or requests..."
                        className={getPreviewInputClass(isPreviewDark && styling.headerLayout !== 'full_banner')}
                        style={{
                          borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle,
                        }}
                      />
                      <button
                        type="button"
                        className={cn('font-semibold shrink-0 transition-all', density.btn)}
                        style={
                          styling.headerLayout === 'full_banner'
                            ? { backgroundColor: '#ffffff', color: colors.primary, borderRadius: buttonRadiusStyle }
                            : getPrimaryBtnStyle()
                        }
                      >
                        Search
                      </button>
                    </div>
                  </div>

                  {/* Feature Cards Strip */}
                  <div
                    onClick={() => selectSection('colors')}
                    title="Click to edit Colours & Surfaces"
                    className={cn(
                      'grid cursor-pointer transition-all',
                      density.sectionPad,
                      density.gap,
                      viewportMode === 'compact' ? 'grid-cols-1' : 'grid-cols-3'
                    )}
                  >
                    {[
                      { title: 'Service Catalogue', desc: 'Browse and request standard services.', color: colors.primary, status: 'Live', statusColor: colors.success || '#10b981' },
                      { title: 'Live Updates', desc: 'Track open requests in real time.', color: colors.secondary, status: 'Active', statusColor: colors.info || '#0ea5e9' },
                      { title: 'Help Centre', desc: 'Guides and answers for your team.', color: colors.accent, status: '24/7', statusColor: colors.warning || '#f59e0b' },
                    ].map((card) => (
                      <div
                        key={card.title}
                        className={cn('transition-all', density.cardPad, cardElevationClass)}
                        style={{
                          borderRadius: cardRadius,
                          backgroundColor: surfaceCardBg,
                          border: `${borderWidthStyle} solid ${surfaceBorder}`,
                        }}
                      >
                        <div className="flex items-center justify-between mb-2.5">
                          <div
                            className="w-7 h-7 flex items-center justify-center text-white text-[10px] font-bold"
                            style={{ backgroundColor: card.color, borderRadius: buttonRadiusStyle }}
                          >
                            {card.title.slice(0, 1)}
                          </div>
                          <span
                            className="px-2 py-0.5 text-[10px] font-semibold"
                            style={getBadgeStyle(card.statusColor)}
                          >
                            {card.status}
                          </span>
                        </div>
                        <div style={getTextRoleStyle('h3')}>
                          {card.title}
                        </div>
                        <p className="mt-1 transition-all" style={{ ...getTextRoleStyle('body'), color: surfaceMuted }}>
                          {card.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </motion.div>
                </StudioDeviceFrame>
              )}

              {/* 1B. PUBLIC FORM PREVIEW */}
              {activeCanvas === 'form' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => selectSection('typography')}
                  className={cn('w-full max-w-xl overflow-hidden transition-all cursor-pointer', elevationClass)}
                  style={{
                    fontFamily: typography.bodyFont,
                    borderRadius: cardRadius,
                    backgroundColor: surfaceBg,
                    color: surfaceText,
                    border: `${borderWidthStyle} solid ${surfaceBorder}`,
                  }}
                >
                  <div
                    className={cn('border-b flex items-center justify-between gap-3', density.sectionPad)}
                    style={{ backgroundColor: surfaceCardBg, borderColor: surfaceBorder }}
                  >
                    <div className="flex items-center gap-2.5">
                      {(isPreviewDark ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight) ? (
                        <img
                          src={isPreviewDark ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight}
                          alt="Logo"
                          className="h-6 object-contain"
                        />
                      ) : (
                        <div
                          className="h-7 w-7 flex items-center justify-center text-white font-bold text-xs"
                          style={{ backgroundColor: colors.primary, borderRadius: buttonRadiusStyle }}
                        >
                          {brand.name.substring(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <h3 className={cn('font-bold', density.h2)} style={{ fontFamily: typography.headingFont }}>
                          Service Request Form
                        </h3>
                        <p className="text-[11px]" style={{ color: surfaceMuted }}>
                          {brand.name} · {voice.tagline || 'Public Intake'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn('font-semibold shrink-0', density.badge)}
                      style={{
                        backgroundColor: `${colors.success || '#10b981'}1c`,
                        color: colors.success || '#10b981',
                        borderRadius: buttonRadiusStyle,
                      }}
                    >
                      Open
                    </span>
                  </div>

                  <div className={cn('space-y-4', density.sectionPad)}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium block">Full Name</label>
                        <input
                          type="text"
                          readOnly
                          value="Jordan Taylor"
                          className={getPreviewInputClass(isPreviewDark)}
                          style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium block">Department</label>
                        <input
                          type="text"
                          readOnly
                          value="Operations"
                          className={getPreviewInputClass(isPreviewDark)}
                          style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium block">Work Email *</label>
                      <input
                        type="email"
                        readOnly
                        value="jordan@invalid"
                        className={getPreviewInputClass(isPreviewDark)}
                        style={{
                          borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle,
                          borderColor: colors.danger || '#ef4444',
                        }}
                      />
                      <p className="text-[10px] font-medium" style={{ color: colors.danger || '#ef4444' }}>
                        Please enter a valid work email address.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium block">Request Details</label>
                      <textarea
                        readOnly
                        rows={2}
                        value="Need onboarding access for two new team members starting Monday."
                        className={getPreviewInputClass(isPreviewDark)}
                        style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                      />
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        className={cn('font-medium border transition-all', density.btn)}
                        style={{ borderRadius: buttonRadiusStyle, borderColor: surfaceBorder, color: surfaceText }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className={cn('font-semibold transition-all', density.btn)}
                        style={getPrimaryBtnStyle()}
                      >
                        Submit Request
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 1C. AI CHAT / SERVICE DESK WIDGET PREVIEW */}
              {activeCanvas === 'chat_widget' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => selectSection('voice')}
                  className={cn('w-full max-w-md overflow-hidden transition-all cursor-pointer', elevationClass)}
                  style={{
                    fontFamily: typography.bodyFont,
                    borderRadius: cardRadius,
                    backgroundColor: surfaceBg,
                    color: surfaceText,
                    border: `${borderWidthStyle} solid ${surfaceBorder}`,
                  }}
                >
                  {/* Widget Header */}
                  <div
                    className="px-5 py-4 text-white flex items-center justify-between gap-3"
                    style={{ background: `linear-gradient(135deg, ${colors.primary}, ${colors.secondary})` }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0 overflow-hidden">
                        {assets.favicon ? (
                          <img src={assets.favicon} alt="Assistant" className="w-6 h-6 object-contain" />
                        ) : (
                          <Bot size={18} className="text-white" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate" style={{ fontFamily: typography.headingFont }}>
                          {brand.name} Assistant
                        </div>
                        <div className="text-[10px] text-white/80 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                          Online · {voice.tone || 'Helpful & Clear'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Conversation Body */}
                  <div className={cn('space-y-3.5', density.sectionPad)} style={{ backgroundColor: surfaceCardBg }}>
                    <div className="flex items-start gap-2.5">
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0 mt-0.5"
                        style={{ backgroundColor: colors.primary }}
                      >
                        AI
                      </div>
                      <div
                        className={cn('p-3 max-w-[85%]', density.body)}
                        style={{
                          backgroundColor: surfaceBg,
                          borderRadius: cardRadius,
                          border: `${borderWidthStyle} solid ${surfaceBorder}`,
                        }}
                      >
                        Hi there! Welcome to <strong>{brand.name}</strong>. {voice.tagline ? `${voice.tagline} — ` : ''}how can I help you today?
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <div
                        className={cn('p-3 max-w-[80%] text-white', density.body)}
                        style={{ backgroundColor: colors.primary, borderRadius: cardRadius }}
                      >
                        Can I check the status of my recent service request?
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0 mt-0.5"
                        style={{ backgroundColor: colors.primary }}
                      >
                        AI
                      </div>
                      <div
                        className={cn('p-3 max-w-[85%] space-y-2', density.body)}
                        style={{
                          backgroundColor: surfaceBg,
                          borderRadius: cardRadius,
                          border: `${borderWidthStyle} solid ${surfaceBorder}`,
                        }}
                      >
                        <p>Of course! Request <strong>#REQ-1042</strong> is currently in progress and on track for completion today.</p>
                        <span
                          className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold"
                          style={{ backgroundColor: `${colors.success || '#10b981'}1c`, color: colors.success || '#10b981' }}
                        >
                          On Track · SLA Met
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Composer */}
                  <div className="p-3 border-t flex items-center gap-2" style={{ borderColor: surfaceBorder, backgroundColor: surfaceBg }}>
                    <input
                      type="text"
                      readOnly
                      placeholder="Ask a question..."
                      className={getPreviewInputClass(isPreviewDark)}
                      style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                    />
                    <button
                      type="button"
                      className="p-2 shrink-0 text-white"
                      style={{ backgroundColor: colors.primary, borderRadius: buttonRadiusStyle }}
                    >
                      <Send size={13} />
                    </button>
                  </div>
                </motion.div>
              )}

              {/* 1D. INTERNAL WORKSPACE SHELL PREVIEW */}
              {activeCanvas === 'workspace' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => selectSection('colors')}
                  className={cn('w-full max-w-3xl overflow-hidden transition-all cursor-pointer', elevationClass)}
                  style={{
                    fontFamily: typography.bodyFont,
                    borderRadius: cardRadius,
                    backgroundColor: surfaceBg,
                    color: surfaceText,
                    border: `${borderWidthStyle} solid ${surfaceBorder}`,
                  }}
                >
                  {/* Top App Navbar */}
                  <div className="h-12 px-4 border-b flex items-center justify-between gap-3" style={{ borderColor: surfaceBorder, backgroundColor: surfaceBg }}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      {(isPreviewDark ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight) ? (
                        <img
                          src={isPreviewDark ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight}
                          alt="Logo"
                          className="h-6 object-contain"
                        />
                      ) : (
                        <div
                          className="w-7 h-7 flex items-center justify-center text-white text-xs font-bold"
                          style={{ backgroundColor: colors.primary, borderRadius: buttonRadiusStyle }}
                        >
                          {brand.name.substring(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="text-xs font-bold truncate" style={{ fontFamily: typography.headingFont }}>
                        {brand.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className={cn('font-semibold transition-all', density.btn)}
                        style={getPrimaryBtnStyle()}
                      >
                        + New Record
                      </button>
                    </div>
                  </div>

                  {/* Sidebar + Data Table */}
                  <div className="grid grid-cols-12 min-h-[340px]">
                    <div className="col-span-3 border-r p-3 space-y-1" style={{ borderColor: surfaceBorder, backgroundColor: surfaceCardBg }}>
                      {['Dashboard', 'Service Requests', 'Accounts', 'Reports'].map((nav, idx) => (
                        <div
                          key={nav}
                          className="px-2.5 py-2 text-xs font-medium flex items-center gap-2"
                          style={
                            idx === 1
                              ? {
                                  backgroundColor: `${colors.primary}18`,
                                  color: colors.primary,
                                  borderRadius: buttonRadiusStyle,
                                  fontWeight: 600,
                                }
                              : { color: surfaceMuted }
                          }
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: idx === 1 ? colors.primary : surfaceBorder }}
                          />
                          <span className="truncate">{nav}</span>
                        </div>
                      ))}
                    </div>
                    <div className={cn('col-span-9 space-y-3', density.sectionPad)}>
                      <div className="flex items-center justify-between">
                        <h4 className={cn('font-bold', density.h2)} style={{ fontFamily: typography.headingFont }}>
                          Service Requests
                        </h4>
                        <span className="text-[11px]" style={{ color: surfaceMuted }}>3 active items</span>
                      </div>
                      <div className="overflow-hidden" style={{ borderRadius: cardRadius, border: `${borderWidthStyle} solid ${surfaceBorder}` }}>
                        {/* Table Header Row */}
                        <div
                          className="px-3.5 py-2 flex items-center justify-between text-[10px] border-b"
                          style={{
                            ...getTextRoleStyle('label'),
                            backgroundColor: (styling.tableHeaderStyle || 'tinted') === 'tinted' ? surfaceCardBg : surfaceBg,
                            borderColor: surfaceBorder,
                            color: surfaceMuted,
                          }}
                        >
                          <span>Request</span>
                          <span>Status</span>
                        </div>
                        {[
                          { id: 'REQ-1042', title: 'New Starter IT Equipment', status: 'Approved', color: colors.success || '#10b981' },
                          { id: 'REQ-1041', title: 'Fleet Vehicle Inspection', status: 'In Review', color: colors.warning || '#f59e0b' },
                          { id: 'REQ-1039', title: 'Access Escalation — Finance', status: 'Urgent', color: colors.danger || '#ef4444' },
                        ].map((row, idx) => (
                          <div
                            key={row.id}
                            className={cn('px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs', idx > 0 && 'border-t')}
                            style={{
                              borderColor: surfaceBorder,
                              backgroundColor:
                                styling.tableStriping === 'subtle' && idx % 2 === 1 ? surfaceCardBg : surfaceBg,
                            }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono text-[10px]" style={{ color: surfaceMuted }}>{row.id}</span>
                              <span className="truncate" style={getTextRoleStyle('body')}>{row.title}</span>
                            </div>
                            <span
                              className="px-2 py-0.5 text-[10px] font-semibold shrink-0"
                              style={getBadgeStyle(row.color)}
                            >
                              {row.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 1E. INTERNAL RECORD FORM PREVIEW */}
              {activeCanvas === 'internal_form' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => selectSection('typography')}
                  className={cn('w-full max-w-3xl overflow-hidden transition-all cursor-pointer', elevationClass)}
                  style={{
                    fontFamily: typography.bodyFont,
                    borderRadius: cardRadius,
                    backgroundColor: surfaceBg,
                    color: surfaceText,
                    border: `${borderWidthStyle} solid ${surfaceBorder}`,
                  }}
                >
                  {/* Record Header Bar */}
                  <div className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3" style={{ borderColor: surfaceBorder, backgroundColor: surfaceCardBg }}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-md" style={{ backgroundColor: `${colors.primary}18`, color: colors.primary }}>
                        REQ-1042
                      </span>
                      <h3 className={cn('font-bold truncate', density.h2)} style={{ fontFamily: typography.headingFont }}>
                        New Starter IT Equipment
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn('font-semibold', density.badge)}
                        style={{ backgroundColor: `${colors.warning || '#f59e0b'}1c`, color: colors.warning || '#f59e0b', borderRadius: buttonRadiusStyle }}
                      >
                        Awaiting Approval
                      </span>
                      <button type="button" className={cn('font-semibold transition-all', density.btn)} style={getPrimaryBtnStyle()}>
                        Save Record
                      </button>
                    </div>
                  </div>

                  {/* 2-Column Record Form + Metadata Rail */}
                  <div className="grid grid-cols-12">
                    <div className={cn('col-span-8 space-y-4 border-r', density.sectionPad)} style={{ borderColor: surfaceBorder }}>
                      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: surfaceMuted }}>
                        Request Details
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium block">Requester</label>
                          <input
                            type="text"
                            readOnly
                            value={senderDisplayName}
                            className={getPreviewInputClass(isPreviewDark)}
                            style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium block">Priority</label>
                          <input
                            type="text"
                            readOnly
                            value="High"
                            className={getPreviewInputClass(isPreviewDark)}
                            style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium block">Summary</label>
                        <textarea
                          readOnly
                          rows={2}
                          value="Provision laptop, monitor, and Aurora workspace access prior to Monday onboarding."
                          className={getPreviewInputClass(isPreviewDark)}
                          style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                        />
                      </div>
                    </div>

                    <div className={cn('col-span-4 space-y-3', density.cardPad)} style={{ backgroundColor: surfaceCardBg }}>
                      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: surfaceMuted }}>
                        Workflow
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span style={{ color: surfaceMuted }}>Owner</span>
                          <span className="font-medium">IT Ops</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span style={{ color: surfaceMuted }}>SLA</span>
                          <span className="font-semibold" style={{ color: colors.success || '#10b981' }}>4h left</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span style={{ color: surfaceMuted }}>Cost Centre</span>
                          <span className="font-mono text-[11px]">CC-402</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 1F. AUTOMATED / TRANSACTIONAL EMAIL PREVIEW */}
              {activeCanvas === 'auto_email' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => selectSection('email')}
                  className={cn('w-full max-w-xl overflow-hidden transition-all cursor-pointer', elevationClass)}
                  style={{
                    fontFamily: typography.bodyFont,
                    borderRadius: cardRadius,
                    backgroundColor: surfaceBg,
                    color: surfaceText,
                    border: `${borderWidthStyle} solid ${surfaceBorder}`,
                  }}
                >
                  {/* Branded Email Top Banner */}
                  <div
                    className="px-6 py-5 text-white flex items-center justify-between gap-3"
                    style={{ backgroundColor: colors.primary }}
                  >
                    <div className="flex items-center gap-2.5">
                      {assets.logoLight || assets.logoDark ? (
                        <img src={assets.logoLight || assets.logoDark} alt="Logo" className="h-6 object-contain" />
                      ) : (
                        <span className="font-bold text-sm" style={{ fontFamily: typography.headingFont }}>{brand.name}</span>
                      )}
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                      Automated Update
                    </span>
                  </div>

                  <div className={cn('space-y-4', density.sectionPad)}>
                    <span
                      className={cn('inline-block font-semibold', density.badge)}
                      style={{ backgroundColor: `${colors.success || '#10b981'}1c`, color: colors.success || '#10b981', borderRadius: buttonRadiusStyle }}
                    >
                      Request Approved
                    </span>
                    <h3 className={cn('font-extrabold', density.h2)} style={{ fontFamily: typography.headingFont }}>
                      Your request #REQ-1042 has been approved
                    </h3>
                    <p className={density.body} style={{ color: surfaceMuted }}>
                      Hi Jordan, great news — your request has been reviewed and approved by the {brand.name} team. You can view the full timeline and next steps in your portal.
                    </p>
                    <div className="pt-1">
                      <button type="button" className={cn('font-semibold transition-all', density.btn)} style={getPrimaryBtnStyle()}>
                        View Request Details
                      </button>
                    </div>
                  </div>

                  <div className="px-6 py-4 border-t text-[10px] space-y-1" style={{ borderColor: surfaceBorder, backgroundColor: surfaceCardBg, color: surfaceMuted }}>
                    <div className="font-medium">{brand.name} · {email.socialLinks?.website || 'aurora.platform'}</div>
                    {email.disclaimer && <p className="italic opacity-80">{email.disclaimer}</p>}
                  </div>
                </motion.div>
              )}

              {/* 2. SIGN-IN SCREEN PREVIEW (NEW!) */}
              {activeCanvas === 'login' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => selectSection('layout')}
                  className={cn(
                    'w-full max-w-3xl overflow-hidden transition-all cursor-pointer',
                    elevationClass,
                    styling.loginLayout === 'split' ? 'grid grid-cols-1 sm:grid-cols-2 min-h-[460px]' : 'p-10 flex items-center justify-center min-h-[460px]'
                  )}
                  style={{
                    fontFamily: typography.bodyFont,
                    borderRadius: cardRadius,
                    backgroundColor: styling.loginLayout === 'centered' ? surfaceCardBg : surfaceBg,
                    color: surfaceText,
                    border: `${borderWidthStyle} solid ${surfaceBorder}`,
                  }}
                >
                  {styling.loginLayout === 'split' && (
                    <div
                      className="p-8 flex flex-col justify-between text-white"
                      style={{ background: `linear-gradient(145deg, ${colors.primary}, ${colors.secondary})` }}
                    >
                      <div className="flex items-center gap-2.5">
                        {assets.logoLight || assets.logoDark ? (
                          <img src={assets.logoLight || assets.logoDark} alt="Logo" className="h-7 object-contain" />
                        ) : (
                          <div className="h-8 w-8 rounded-lg bg-white/20 flex items-center justify-center font-bold text-xs">
                            {brand.name.substring(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span className="font-bold text-sm" style={{ fontFamily: typography.headingFont }}>
                          {brand.name}
                        </span>
                      </div>
                      <div className="space-y-2">
                        <h3 className={cn('font-extrabold', density.h2)} style={{ fontFamily: typography.headingFont }}>
                          {voice.tagline || 'Modern Platform Excellence'}
                        </h3>
                        <p className={cn('text-white/80', density.body)}>
                          {voice.boilerplate || 'Delivering clear, reliable workflows for your organisation.'}
                        </p>
                      </div>
                      <div className="text-[11px] text-white/60">
                        {email.socialLinks?.website || `${brand.name} Portal`}
                      </div>
                    </div>
                  )}

                  <div
                    className={cn(
                      'w-full flex flex-col justify-center',
                      styling.loginLayout === 'centered' ? cn('max-w-sm', density.sectionPad, cardElevationClass) : density.sectionPad
                    )}
                    style={
                      styling.loginLayout === 'centered'
                        ? {
                            backgroundColor: surfaceBg,
                            borderRadius: cardRadius,
                            border: `${borderWidthStyle} solid ${surfaceBorder}`,
                          }
                        : undefined
                    }
                  >
                    {styling.loginLayout === 'centered' && (
                      <div className="flex justify-center mb-5">
                        {(isPreviewDark ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight) ? (
                          <img
                            src={isPreviewDark ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight}
                            alt="Logo"
                            className="h-8 object-contain"
                          />
                        ) : (
                          <div
                            className="h-10 w-10 flex items-center justify-center text-white font-bold text-sm"
                            style={{ backgroundColor: colors.primary, borderRadius: buttonRadiusStyle }}
                          >
                            {brand.name.substring(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                    )}

                    <div className={cn('space-y-1 mb-5', styling.loginLayout === 'centered' && 'text-center')}>
                      <h3 className={cn('font-bold', density.h2)} style={{ fontFamily: typography.headingFont }}>
                        Sign in to {brand.name}
                      </h3>
                      <p className={density.body} style={{ color: surfaceMuted }}>
                        Enter your work email and password to continue.
                      </p>
                    </div>

                    <div className="space-y-3.5">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium block">Work Email</label>
                        <input
                          type="email"
                          readOnly
                          value="alex@company.com"
                          className={getPreviewInputClass(isPreviewDark)}
                          style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium block">Password</label>
                        <input
                          type="password"
                          readOnly
                          value="••••••••••••"
                          className={getPreviewInputClass(isPreviewDark)}
                          style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                        />
                      </div>
                      <button
                        type="button"
                        className={cn('w-full font-semibold mt-2 transition-all', density.btn)}
                        style={getPrimaryBtnStyle()}
                      >
                        Sign In
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 3. OFFICIAL DOCUMENT / LETTERHEAD PREVIEW */}
              {activeCanvas === 'letterhead' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    'w-full max-w-xl bg-white text-zinc-900 overflow-hidden flex flex-col justify-between relative transition-all',
                    elevationClass
                  )}
                  style={{
                    fontFamily: typography.bodyFont || 'sans-serif',
                    borderRadius: cardRadius,
                    border: `${borderWidthStyle} solid #e2e8f0`,
                    minHeight: '580px',
                  }}
                >
                  {/* Subtle Watermark Overlay */}
                  {(styling.documentWatermarkText || assets.watermark) && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.07] select-none">
                      {assets.watermark ? (
                        <img src={assets.watermark} alt="Watermark" className="w-64 h-64 object-contain -rotate-12" />
                      ) : (
                        <span
                          className="text-5xl font-black uppercase tracking-widest -rotate-24 text-zinc-900"
                          style={{ fontFamily: typography.headingFont }}
                        >
                          {styling.documentWatermarkText}
                        </span>
                      )}
                    </div>
                  )}

                  {assets.letterheadBanner && (
                    <div className="w-full h-20 overflow-hidden border-b border-zinc-200 shrink-0 relative z-10">
                      <img src={assets.letterheadBanner} alt="Letterhead banner" className="w-full h-full object-cover" />
                    </div>
                  )}

                  <div className={cn('flex-1 flex flex-col justify-between gap-6 relative z-10 transition-all', density.sectionPad)}>
                    <div
                      onClick={() => selectSection('layout')}
                      className={cn(
                        'border-b-2 pb-5 cursor-pointer',
                        styling.documentHeaderAlign === 'centered'
                          ? 'flex flex-col items-center text-center gap-2'
                          : styling.documentHeaderAlign === 'left'
                          ? 'flex items-center gap-3'
                          : 'flex items-start justify-between'
                      )}
                      style={{ borderColor: colors.primary }}
                    >
                      {styling.documentHeaderAlign !== 'split' &&
                        (assets.logoDark || assets.logoLight ? (
                          <img src={assets.logoDark || assets.logoLight} alt="Logo" className="h-9 object-contain" />
                        ) : (
                          <div
                            className="h-9 w-9 flex items-center justify-center text-white font-bold text-xs shrink-0"
                            style={{ backgroundColor: colors.primary, borderRadius: buttonRadiusStyle }}
                          >
                            {brand.name.substring(0, 2).toUpperCase()}
                          </div>
                        ))}
                      <div>
                        <h3
                          className={cn('font-extrabold tracking-tight transition-all', density.h2)}
                          style={{ fontFamily: typography.headingFont, color: colors.primary }}
                        >
                          {brand.name.toUpperCase()}
                        </h3>
                        <p className={cn('text-zinc-500 mt-0.5', density.body)}>{voice.tagline || 'Official Statement of Record'}</p>
                      </div>
                      {styling.documentHeaderAlign === 'split' &&
                        (assets.logoDark || assets.logoLight ? (
                          <img src={assets.logoDark || assets.logoLight} alt="Logo" className="h-9 object-contain" />
                        ) : (
                          <div
                            className="h-9 w-9 flex items-center justify-center text-white font-bold text-xs shrink-0"
                            style={{ backgroundColor: colors.primary, borderRadius: buttonRadiusStyle }}
                          >
                            {brand.name.substring(0, 2).toUpperCase()}
                          </div>
                        ))}
                    </div>

                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-xs text-zinc-500">
                        <span className="font-semibold text-zinc-900" style={{ fontFamily: typography.headingFont }}>
                          Quarterly Operations Summary
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                          style={{ backgroundColor: `${colors.success || '#10b981'}1c`, color: colors.success || '#10b981' }}
                        >
                          Approved
                        </span>
                      </div>
                      <p className={cn('text-zinc-600 transition-all', density.body)}>
                        {voice.boilerplate || 'Delivering clear, reliable workflows for your organisation.'}
                      </p>
                      <div
                        onClick={() => selectSection('voice')}
                        className={cn('border cursor-pointer transition-all', density.cardPad)}
                        style={{
                          backgroundColor: `${colors.primary}08`,
                          borderColor: `${colors.primary}30`,
                          borderRadius: cardRadius,
                        }}
                      >
                        <p className="text-xs font-semibold" style={{ color: colors.primary }}>
                          Writing Style Guidelines
                        </p>
                        <p className={cn('text-zinc-600 mt-1', density.body)}>
                          Tone: "{voice.tone || 'Professional & Approachable'}"
                        </p>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-zinc-200 text-[10px] text-zinc-400 flex items-center justify-between gap-2">
                      <span className="truncate">
                        {styling.documentFooterText || email.socialLinks?.website || tenant?.name || brand.name}
                      </span>
                      <span className="shrink-0">Page 1 of 1</span>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 4. DASHBOARD / CHART PREVIEW */}
              {activeCanvas === 'chart' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="w-full max-w-3xl space-y-4 transition-all"
                  style={{ fontFamily: typography.bodyFont }}
                >
                  {/* KPI Row with Semantic Status Colours */}
                  <div className={cn('grid grid-cols-1 sm:grid-cols-3', density.gap)}>
                    {[
                      { label: 'Quarterly Revenue', value: '$842,500', delta: '+24.8%', color: colors.success || '#10b981' },
                      { label: 'Pending Reviews', value: '18', delta: 'Due Soon', color: colors.warning || '#f59e0b' },
                      { label: 'Escalations', value: '2', delta: 'Action', color: colors.danger || '#ef4444' },
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        onClick={() => selectSection('colors')}
                        className={cn('cursor-pointer transition-all', density.cardPad, cardElevationClass)}
                        style={{
                          borderRadius: cardRadius,
                          backgroundColor: surfaceBg,
                          color: surfaceText,
                          border: `${borderWidthStyle} solid ${surfaceBorder}`,
                        }}
                      >
                        <div className="text-[11px] font-medium" style={{ color: surfaceMuted }}>{kpi.label}</div>
                        <div className="flex items-baseline justify-between mt-2">
                          <span className={cn('font-extrabold', density.h2)} style={{ fontFamily: typography.headingFont }}>
                            {kpi.value}
                          </span>
                          <span
                            className={cn('font-semibold', density.badge)}
                            style={{ backgroundColor: `${kpi.color}20`, color: kpi.color, borderRadius: buttonRadiusStyle }}
                          >
                            {kpi.delta}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Main Chart Card */}
                  <div
                    onClick={() => selectSection('colors')}
                    className={cn('space-y-5 cursor-pointer transition-all', density.sectionPad, elevationClass)}
                    style={{
                      borderRadius: cardRadius,
                      backgroundColor: surfaceBg,
                      color: surfaceText,
                      border: `${borderWidthStyle} solid ${surfaceBorder}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className={cn('font-bold', density.h2)} style={{ fontFamily: typography.headingFont }}>
                          Performance by Series
                        </h3>
                        <p className={cn('mt-0.5', density.body)} style={{ color: surfaceMuted }}>
                          Automatically applied to Aurora dashboards and reports.
                        </p>
                      </div>
                      <button
                        type="button"
                        className={cn('font-semibold shrink-0 transition-all', density.btn)}
                        style={getPrimaryBtnStyle()}
                      >
                        Export Report
                      </button>
                    </div>

                    <div
                      className="h-48 flex items-end justify-between gap-4 pt-4 border-t"
                      style={{ borderColor: surfaceBorder }}
                    >
                      {(colors.chartPalette || ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']).map(
                        (cp, idx) => {
                          const heights = [45, 72, 58, 94, 80, 100];
                          return (
                            <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                              <div
                                className="w-full rounded-t-lg transition-all duration-300"
                                style={{ height: `${heights[idx % heights.length]}%`, backgroundColor: cp }}
                              />
                              <span className="text-[10px] font-mono" style={{ color: surfaceMuted }}>S{idx + 1}</span>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 5. EMAIL SIGNATURE PREVIEW */}
              {activeCanvas === 'email' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn('w-full max-w-2xl overflow-hidden transition-all', elevationClass)}
                  style={{
                    fontFamily: typography.bodyFont,
                    borderRadius: cardRadius,
                    backgroundColor: surfaceBg,
                    color: surfaceText,
                    border: `${borderWidthStyle} solid ${surfaceBorder}`,
                  }}
                >
                  <div className="px-6 py-4 border-b space-y-1" style={{ backgroundColor: surfaceCardBg, borderColor: surfaceBorder }}>
                    <div className="text-sm font-semibold" style={{ fontFamily: typography.headingFont }}>
                      Welcome to {brand.name}
                    </div>
                    <div className="text-xs" style={{ color: surfaceMuted }}>
                      From: {senderDisplayName} &lt;{user?.email || 'hello@company.com'}&gt;
                    </div>
                  </div>

                  <div className={cn('space-y-6 transition-all', density.sectionPad)}>
                    <div className={cn('space-y-2 transition-all', density.body)} style={{ color: surfaceMuted }}>
                      <p>Hi Jordan,</p>
                      <p>
                        {voice.boilerplate || 'Delivering clear, reliable workflows for your organisation.'} Let us know if you need anything else to get started.
                      </p>
                      <p>Kind regards,</p>
                    </div>

                    <div
                      onClick={() => selectSection('email')}
                      title="Click to edit Email & Links"
                      className={cn('cursor-pointer space-y-4 transition-all', density.cardPad, cardElevationClass)}
                      style={{
                        borderRadius: cardRadius,
                        backgroundColor: surfaceCardBg,
                        border: `${borderWidthStyle} solid ${surfaceBorder}`,
                      }}
                    >
                      <div className="flex items-center gap-4 pb-4 border-b" style={{ borderColor: surfaceBorder }}>
                        {(email.signatureTemplate || 'standard') !== 'compact' && (
                          <div
                            className="h-11 w-11 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
                            style={{ backgroundColor: colors.primary }}
                          >
                            {senderInitials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold truncate" style={{ fontFamily: typography.headingFont }}>
                            {senderDisplayName}
                          </h4>
                          <p className="text-xs" style={{ color: surfaceMuted }}>Operations Director</p>
                          <p className="text-xs font-semibold" style={{ color: colors.primary }}>{brand.name}</p>
                        </div>
                        {email.signatureTemplate === 'executive' && (assets.logoLight || assets.logoDark) && (
                          <img
                            src={isPreviewDark ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight}
                            alt="Logo"
                            className="h-7 object-contain ml-auto shrink-0"
                          />
                        )}
                      </div>

                      <div className="text-[11px] space-y-1.5" style={{ color: surfaceMuted }}>
                        {email.socialLinks?.website && (
                          <p className="flex items-center gap-1.5">
                            <Globe className="w-3 h-3 shrink-0" style={{ color: colors.primary }} />
                            <span className="truncate">{email.socialLinks.website}</span>
                          </p>
                        )}
                        {email.socialLinks?.linkedin && (
                          <p className="flex items-center gap-1.5">
                            <Linkedin className="w-3 h-3 shrink-0" style={{ color: colors.primary }} />
                            <span className="truncate">{email.socialLinks.linkedin}</span>
                          </p>
                        )}
                        {email.disclaimer && (
                          <p className="text-[10px] italic pt-1 leading-relaxed opacity-80">{email.disclaimer}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 6. FULL BRAND SHEET + LINK SHARE CARD PREVIEW */}
              {activeCanvas === 'sheet' && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn('w-full max-w-3xl space-y-6 transition-all', density.sectionPad, elevationClass)}
                  style={{
                    fontFamily: typography.bodyFont,
                    borderRadius: cardRadius,
                    backgroundColor: surfaceBg,
                    color: surfaceText,
                    border: `${borderWidthStyle} solid ${surfaceBorder}`,
                  }}
                >
                  <div
                    onClick={() => selectSection('identity')}
                    className="flex items-center justify-between gap-4 pb-5 border-b-2 cursor-pointer"
                    style={{ borderColor: colors.primary }}
                  >
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-widest" style={{ color: colors.primary }}>
                        Brand Identity Sheet
                      </div>
                      <h2 className={cn('font-extrabold mt-1 transition-all', density.h1)} style={{ fontFamily: typography.headingFont }}>
                        {brand.name}
                      </h2>
                      {voice.tagline && <p className={cn('mt-1', density.body)} style={{ color: surfaceMuted }}>{voice.tagline}</p>}
                    </div>
                    {(isPreviewDark ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight) && (
                      <img
                        src={isPreviewDark ? assets.logoLight || assets.logoDark : assets.logoDark || assets.logoLight}
                        alt="Brand logo"
                        className="h-10 object-contain"
                      />
                    )}
                  </div>

                  {/* Core + Semantic Swatches */}
                  <div onClick={() => selectSection('colors')} className="space-y-3 cursor-pointer">
                    <div className="text-xs font-semibold">Core &amp; Status Colours</div>
                    <div className={cn('grid grid-cols-3', density.gap)}>
                      {[
                        { label: 'Primary', hex: colors.primary, contrast: primaryContrast },
                        { label: 'Secondary', hex: colors.secondary, contrast: secondaryContrast },
                        { label: 'Accent', hex: colors.accent, contrast: accentContrast },
                      ].map((sw) => (
                        <div
                          key={sw.label}
                          className="overflow-hidden transition-all"
                          style={{ borderRadius: cardRadius, border: `${borderWidthStyle} solid ${surfaceBorder}` }}
                        >
                          <div className="h-12" style={{ backgroundColor: sw.hex }} />
                          <div className="p-2.5 flex items-center justify-between">
                            <div>
                              <div className="text-xs font-semibold">{sw.label}</div>
                              <div className="text-[10px] font-mono uppercase" style={{ color: surfaceMuted }}>{sw.hex}</div>
                            </div>
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                              {sw.contrast.level}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { label: 'Success', hex: colors.success || '#10b981' },
                        { label: 'Warning', hex: colors.warning || '#f59e0b' },
                        { label: 'Error', hex: colors.danger || '#ef4444' },
                        { label: 'Info', hex: colors.info || '#0ea5e9' },
                      ].map((s) => (
                        <div
                          key={s.label}
                          className="px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-[11px] font-medium"
                          style={{ backgroundColor: `${s.hex}18`, color: s.hex }}
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.hex }} />
                          <span>{s.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Type Scale Live Specimen */}
                  <div
                    onClick={() => selectSection('typography')}
                    className={cn('space-y-2.5 cursor-pointer transition-all', density.cardPad)}
                    style={{ borderRadius: cardRadius, backgroundColor: surfaceCardBg, border: `${borderWidthStyle} solid ${surfaceBorder}` }}
                  >
                    <div style={{ ...getTextRoleStyle('label'), color: colors.primary }}>Type Scale Specimen</div>
                    <div style={getTextRoleStyle('h1')}>Heading 1 — {typeScale.h1.size}</div>
                    <div style={getTextRoleStyle('h2')}>Heading 2 — {typeScale.h2.size}</div>
                    <div style={getTextRoleStyle('h3')}>Heading 3 — {typeScale.h3.size}</div>
                    <p style={{ ...getTextRoleStyle('body'), color: surfaceMuted }}>
                      Body ({typeScale.body.size}) — Clear, legible enterprise copy designed for forms, portals, and documents.
                    </p>
                  </div>

                  {/* Components Specimen */}
                  <div onClick={() => selectSection('typography')} className={cn('grid grid-cols-1 sm:grid-cols-2 cursor-pointer', density.gap)}>
                    <div
                      className={cn('space-y-2.5 transition-all', density.cardPad)}
                      style={{ borderRadius: cardRadius, backgroundColor: surfaceCardBg, border: `${borderWidthStyle} solid ${surfaceBorder}` }}
                    >
                      <div className="text-[10px] uppercase tracking-wider" style={{ color: surfaceMuted }}>Buttons &amp; Inputs</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" className={cn('font-semibold transition-all', density.btn)} style={getPrimaryBtnStyle()}>
                          Primary
                        </button>
                        <button
                          type="button"
                          className={cn('font-medium border transition-all', density.btn)}
                          style={{ borderRadius: buttonRadiusStyle, borderColor: surfaceBorder, color: surfaceText }}
                        >
                          Secondary
                        </button>
                      </div>
                      <input
                        type="text"
                        readOnly
                        placeholder="Sample form input..."
                        className={getPreviewInputClass(isPreviewDark)}
                        style={{ borderRadius: styling.inputStyle === 'underlined' ? '0px' : buttonRadiusStyle }}
                      />
                    </div>

                    {/* Social / Link Share Preview Card */}
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        selectSection('assets');
                      }}
                      className="overflow-hidden flex flex-col justify-between transition-all cursor-pointer"
                      style={{ borderRadius: cardRadius, backgroundColor: surfaceCardBg, border: `${borderWidthStyle} solid ${surfaceBorder}` }}
                    >
                      <div
                        className="h-24 flex items-center justify-center overflow-hidden"
                        style={{
                          background: assets.socialOgImage
                            ? undefined
                            : `linear-gradient(135deg, ${colors.primary}25, ${colors.secondary}25)`,
                        }}
                      >
                        {assets.socialOgImage ? (
                          <img src={assets.socialOgImage} alt="Social share card" className="w-full h-full object-cover" />
                        ) : (
                          <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: colors.primary }}>
                            <Share2 size={13} />
                            <span>Social Share Preview</span>
                          </div>
                        )}
                      </div>
                      <div className="p-3">
                        <div className="text-[10px] uppercase tracking-wide" style={{ color: surfaceMuted }}>
                          {email.socialLinks?.website?.replace(/^https?:\/\//, '') || 'portal.aurora.platform'}
                        </div>
                        <div className="text-xs font-semibold truncate mt-0.5" style={{ fontFamily: typography.headingFont }}>
                          {brand.name} — {voice.tagline || 'Official Portal'}
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </main>

        {/* ── COLUMN 3: RIGHT PROPERTIES INSPECTOR (360px) ── */}
        <motion.aside
          initial={false}
          animate={{
            width: rightCollapsed ? 0 : 360,
            opacity: rightCollapsed ? 0 : 1,
          }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className={cn(
            'flex-shrink-0 bg-white dark:bg-zinc-900 flex flex-col overflow-hidden',
            !rightCollapsed && 'border-l border-zinc-200 dark:border-zinc-800'
          )}
        >
          {/* Inspector Header (h-11) */}
          <div className="h-11 px-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <activeSectionMeta.icon size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                {activeSectionMeta.label}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRightCollapsed(true)}
              className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Collapse properties panel"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Mobile Section Switcher inside Inspector (< md) */}
          <div className="flex md:hidden items-center gap-1 px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto no-scrollbar shrink-0">
            {sectionItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer',
                  activeSection === item.id
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Inspector Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
            {/* 0. IDENTITY */}
            {activeSection === 'identity' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Brand Name</label>
                  <Input
                    disabled={!canManageBrands}
                    value={brand.name}
                    onChange={(e: any) => setBrand({ ...brand, name: e.target.value })}
                    placeholder="e.g. Acme Corporate"
                    className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Description</label>
                  <textarea
                    disabled={!canManageBrands}
                    rows={3}
                    placeholder="Where is this brand used? (e.g. Customer portals and PDFs)"
                    value={brand.description || ''}
                    onChange={(e) => setBrand({ ...brand, description: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Default Theme Mode */}
                <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Default Theme Mode</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'light', label: 'Light' },
                      { id: 'dark', label: 'Dark' },
                      { id: 'system', label: 'System' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!canManageBrands}
                        onClick={() => {
                          setBrand({ ...brand, styling: { ...styling, themeMode: m.id as any } });
                          if (m.id === 'dark') setPreviewSurface('dark');
                          if (m.id === 'light') setPreviewSurface('light');
                        }}
                        className={cn(
                          'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                          (styling.themeMode || 'light') === m.id
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                        )}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Brand Lock / Governance (Canva Enterprise style) */}
                <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-indigo-600 dark:text-indigo-400" />
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Brand Governance</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Restrict Site, Form, and Document builders to approved brand tokens.
                  </p>
                  {[
                    { key: 'lockColors' as const, label: 'Lock Brand Colours' },
                    { key: 'lockFonts' as const, label: 'Lock Brand Fonts' },
                  ].map((item) => {
                    const checked = Boolean(brandLock[item.key]);
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                      >
                        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{item.label}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          disabled={!canManageBrands}
                          onClick={() =>
                            setBrand({
                              ...brand,
                              metadata: {
                                ...(brand.metadata || {}),
                                brandLock: { ...brandLock, [item.key]: !checked },
                              },
                            })
                          }
                          className={cn(
                            'h-5 w-9 rounded-full relative transition-colors cursor-pointer disabled:opacity-50',
                            checked ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-700'
                          )}
                        >
                          <span
                            className={cn(
                              'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-2xs transition-all',
                              checked ? 'right-0.5' : 'left-0.5'
                            )}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {!draftMode && !isNewBrand && (
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div>
                      <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Default Brand</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Applied automatically across Aurora workspaces and reports.
                      </div>
                    </div>
                    {brand.isDefault ? (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/20">
                        <Star size={12} className="fill-current" />
                        Currently Default Brand
                      </div>
                    ) : canManageBrands ? (
                      <Button
                        onClick={async () => {
                          try {
                            await setDefaultBrandKit(brand.id);
                            const updated = { ...brand, isDefault: true };
                            setBrand(updated);
                            savedSnapshotRef.current = JSON.stringify(updated);
                          } catch {
                            // handled in hook
                          }
                        }}
                        className="w-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 text-xs font-medium py-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Star size={13} />
                        <span>Set as Default Brand</span>
                      </Button>
                    ) : null}
                  </div>
                )}
              </div>
            )}

            {/* 1. COLOURS (Core + Surfaces + Semantic Status + Chart Palette) */}
            {activeSection === 'colors' && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <div>
                    <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Core Brand Colours</h4>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Badges check white button text contrast (AA 4.5:1+ recommended).
                    </p>
                  </div>

                  {[
                    { key: 'primary' as const, label: 'Primary', contrast: primaryContrast },
                    { key: 'secondary' as const, label: 'Secondary', contrast: secondaryContrast },
                    { key: 'accent' as const, label: 'Accent', contrast: accentContrast },
                  ].map(({ key, label, contrast }) => (
                    <div
                      key={key}
                      className="p-3 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{label}</label>
                        <div className="flex items-center gap-1">
                          <span
                            title={`Contrast against white: ${contrast.ratio}:1`}
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium',
                              contrast.level === 'Low'
                                ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/20'
                                : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/20'
                            )}
                          >
                            {contrast.level === 'Low' ? <AlertTriangle className="w-2.5 h-2.5" /> : <CheckCircle2 className="w-2.5 h-2.5" />}
                            {contrast.level} · {contrast.ratio}:1
                          </span>
                          {contrast.level === 'Low' && canManageBrands && (
                            <button
                              type="button"
                              onClick={() => {
                                const fixed = nudgeHexForContrast(colors[key], '#ffffff', 4.5);
                                setBrand({ ...brand, colors: { ...colors, [key]: fixed } });
                                toast.success(`Adjusted ${label} to ${fixed.toUpperCase()} for WCAG AA contrast.`);
                              }}
                              className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 cursor-pointer"
                            >
                              Fix
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          disabled={!canManageBrands}
                          value={/^#[0-9a-fA-F]{6}$/.test(colors[key]) ? colors[key] : '#4f46e5'}
                          onChange={(e) => setBrand({ ...brand, colors: { ...colors, [key]: e.target.value } })}
                          className="h-8 w-8 rounded-lg cursor-pointer border-0 p-0 shadow-xs shrink-0"
                        />
                        <Input
                          disabled={!canManageBrands}
                          value={colors[key]}
                          onChange={(e: any) => setBrand({ ...brand, colors: { ...colors, [key]: e.target.value } })}
                          className="font-mono text-xs uppercase bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Auto-Generated Primary Tint & Shade Ramp (50–900) */}
                {primaryTintRamp.length > 0 && (
                  <div className="space-y-2 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        Primary Tint Ramp (50–900)
                      </h4>
                      <span className="text-[10px] text-zinc-400">Click to copy</span>
                    </div>
                    <div className="grid grid-cols-9 gap-1">
                      {primaryTintRamp.map((swatch) => (
                        <button
                          key={swatch.step}
                          type="button"
                          title={`Primary ${swatch.step}: ${swatch.hex.toUpperCase()} (click to copy)`}
                          onClick={() => {
                            navigator.clipboard?.writeText(swatch.hex.toUpperCase());
                            toast.success(`Copied ${swatch.hex.toUpperCase()}`);
                          }}
                          className="group flex flex-col items-center gap-1 cursor-pointer"
                        >
                          <div
                            className="w-full h-7 rounded-md ring-1 ring-black/10 group-hover:scale-105 transition-transform"
                            style={{ backgroundColor: swatch.hex }}
                          />
                          <span className="text-[9px] font-mono text-zinc-400">{swatch.step}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Surface & Neutral Palette (Light & Dark Mode Tokens) */}
                <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Surface Tokens</h4>
                    <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
                      {(['light', 'dark'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            setColorSurfaceTab(mode);
                            setPreviewSurface(mode);
                          }}
                          className={cn(
                            'px-2 py-0.5 rounded-md text-[10px] font-medium capitalize transition-colors cursor-pointer',
                            colorSurfaceTab === mode
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                          )}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  {colorSurfaceTab === 'light' ? (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        {(['neutral', 'slate', 'stone'] as const).map((presetKey) => {
                          const p = NEUTRAL_SURFACE_PRESETS[presetKey];
                          return (
                            <button
                              key={presetKey}
                              type="button"
                              disabled={!canManageBrands}
                              onClick={() =>
                                setBrand({
                                  ...brand,
                                  styling: { ...styling, neutralPreset: presetKey },
                                  colors: {
                                    ...colors,
                                    background: p.background,
                                    surface: p.surface,
                                    text: p.text,
                                    muted: p.muted,
                                    border: p.border,
                                  },
                                })
                              }
                              className={cn(
                                'p-2 rounded-lg border text-[11px] font-medium text-center transition-all cursor-pointer',
                                (styling.neutralPreset || 'slate') === presetKey
                                  ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                              )}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { key: 'background' as const, label: 'Background' },
                          { key: 'surface' as const, label: 'Card Surface' },
                          { key: 'text' as const, label: 'Body Text' },
                          { key: 'muted' as const, label: 'Muted Text' },
                          { key: 'border' as const, label: 'Borders' },
                        ].map(({ key, label }) => (
                          <div key={key} className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                            <input
                              type="color"
                              disabled={!canManageBrands}
                              value={/^#[0-9a-fA-F]{6}$/.test(colors[key]) ? colors[key] : '#ffffff'}
                              onChange={(e) => setBrand({ ...brand, colors: { ...colors, [key]: e.target.value } })}
                              className="h-6 w-6 rounded cursor-pointer border-0 p-0 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-[10px] text-zinc-500 leading-none">{label}</div>
                              <div className="text-[10px] font-mono uppercase truncate mt-0.5">{colors[key]}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                      {/* Light Contrast Audit + Auto-Fix */}
                      <div className="p-2.5 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Readability Check (WCAG AA)
                        </div>
                        {[
                          { label: 'Body on Background', check: bodyBgContrast, fgKey: 'text' as const, bgVal: colors.background || '#ffffff' },
                          { label: 'Muted on Surface', check: mutedSurfaceContrast, fgKey: 'muted' as const, bgVal: colors.surface || '#f8fafc' },
                        ].map((row) => (
                          <div key={row.label} className="flex items-center justify-between text-[11px]">
                            <span className="text-zinc-600 dark:text-zinc-400">{row.label}</span>
                            <div className="flex items-center gap-1.5">
                              <span className={row.check.level === 'Low' ? 'text-amber-600 font-semibold' : 'text-emerald-600 font-medium'}>
                                {row.check.level} · {row.check.ratio}:1
                              </span>
                              {row.check.level === 'Low' && canManageBrands && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const fixed = nudgeHexForContrast(colors[row.fgKey], row.bgVal, 4.5);
                                    setBrand({ ...brand, colors: { ...colors, [row.fgKey]: fixed } });
                                    toast.success(`Adjusted ${row.label} for WCAG AA contrast.`);
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 text-[10px] font-semibold cursor-pointer"
                                >
                                  Fix
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { key: 'primary' as const, label: 'Dark Primary' },
                          { key: 'background' as const, label: 'Dark Canvas' },
                          { key: 'surface' as const, label: 'Dark Surface' },
                          { key: 'text' as const, label: 'Dark Text' },
                          { key: 'muted' as const, label: 'Dark Muted' },
                          { key: 'border' as const, label: 'Dark Border' },
                        ].map(({ key, label }) => {
                          const val = darkColors[key] || DEFAULT_DARK_COLORS[key];
                          return (
                            <div key={key} className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                              <input
                                type="color"
                                disabled={!canManageBrands}
                                value={/^#[0-9a-fA-F]{6}$/.test(val) ? val : DEFAULT_DARK_COLORS[key]}
                                onChange={(e) =>
                                  setBrand({
                                    ...brand,
                                    colors: { ...colors, dark: { ...darkColors, [key]: e.target.value } },
                                  })
                                }
                                className="h-6 w-6 rounded cursor-pointer border-0 p-0 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-[10px] text-zinc-500 leading-none">{label}</div>
                                <div className="text-[10px] font-mono uppercase truncate mt-0.5">{val}</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="p-2.5 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[11px]">
                        <span className="text-zinc-600 dark:text-zinc-400">Dark Text Contrast</span>
                        <div className="flex items-center gap-1.5">
                          <span className={darkBodyBgContrast.level === 'Low' ? 'text-amber-600 font-semibold' : 'text-emerald-600 font-medium'}>
                            {darkBodyBgContrast.level} · {darkBodyBgContrast.ratio}:1
                          </span>
                          {darkBodyBgContrast.level === 'Low' && canManageBrands && (
                            <button
                              type="button"
                              onClick={() => {
                                const fixed = nudgeHexForContrast(darkColors.text, darkColors.background, 4.5);
                                setBrand({ ...brand, colors: { ...colors, dark: { ...darkColors, text: fixed } } });
                                toast.success('Adjusted Dark Mode text for WCAG AA contrast.');
                              }}
                              className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 text-[10px] font-semibold cursor-pointer"
                            >
                              Fix
                            </button>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Semantic Status Colours */}
                <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Status Colours</h4>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Used for badges, form alerts, and KPI indicators.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { key: 'success' as const, label: 'Success', fallback: '#10b981' },
                      { key: 'warning' as const, label: 'Warning', fallback: '#f59e0b' },
                      { key: 'danger' as const, label: 'Error', fallback: '#ef4444' },
                      { key: 'info' as const, label: 'Info', fallback: '#0ea5e9' },
                    ].map(({ key, label, fallback }) => {
                      const val = colors[key] || fallback;
                      return (
                        <div key={key} className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                          <input
                            type="color"
                            disabled={!canManageBrands}
                            value={/^#[0-9a-fA-F]{6}$/.test(val) ? val : fallback}
                            onChange={(e) => setBrand({ ...brand, colors: { ...colors, [key]: e.target.value } })}
                            className="h-6 w-6 rounded cursor-pointer border-0 p-0 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] text-zinc-500 leading-none">{label}</div>
                            <div className="text-[10px] font-mono uppercase truncate mt-0.5">{val}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 6-Color Chart Palette */}
                <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Chart &amp; Report Palette</h4>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      6-series palette used across dashboards and reports.
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(colors.chartPalette || ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']).map(
                      (cp, idx) => (
                        <div
                          key={idx}
                          className="p-2 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 space-y-1 text-center"
                        >
                          <input
                            type="color"
                            disabled={!canManageBrands}
                            value={/^#[0-9a-fA-F]{6}$/.test(cp) ? cp : '#4f46e5'}
                            onChange={(e) => {
                              const next = [...colors.chartPalette];
                              next[idx] = e.target.value;
                              setBrand({ ...brand, colors: { ...colors, chartPalette: next } });
                            }}
                            className="h-7 w-full rounded-md cursor-pointer border-0 p-0"
                          />
                          <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 uppercase block truncate">
                            {cp}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 2. LOGOS & MEDIA */}
            {activeSection === 'assets' && (
              <div className="space-y-4">
                {canManageBrands && (
                  <button
                    type="button"
                    onClick={() => setIsLogoStudioOpen(true)}
                    className="w-full p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 hover:bg-indigo-100/70 dark:hover:bg-indigo-500/20 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-1.5 rounded-lg bg-indigo-600 text-white shrink-0">
                        <Wand2 size={14} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-white">Logo Studio</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          Generate SVG/PNG logos &amp; app icon
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={14} className="text-indigo-500 shrink-0" />
                  </button>
                )}

                {[
                  {
                    field: 'logoDark' as const,
                    label: 'Logo (Light Backgrounds)',
                    placeholder: 'https://example.com/logo-dark.png',
                    previewBg: 'bg-white border-zinc-200',
                  },
                  {
                    field: 'logoLight' as const,
                    label: 'Logo (Dark Backgrounds)',
                    placeholder: 'https://example.com/logo-light.png',
                    previewBg: 'bg-zinc-950 border-zinc-800',
                  },
                  {
                    field: 'favicon' as const,
                    label: 'Browser Icon (Favicon)',
                    placeholder: 'https://example.com/favicon.png',
                    previewBg: 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800',
                  },
                  {
                    field: 'letterheadBanner' as const,
                    label: 'Document Banner',
                    placeholder: 'https://example.com/banner.png',
                    previewBg: 'bg-white border-zinc-200',
                  },
                  {
                    field: 'socialOgImage' as const,
                    label: 'Social Share Image (OG Card)',
                    placeholder: 'https://example.com/share-card.png',
                    previewBg: 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800',
                  },
                  {
                    field: 'watermark' as const,
                    label: 'PDF Watermark Image',
                    placeholder: 'https://example.com/watermark.png',
                    previewBg: 'bg-white border-zinc-200',
                  },
                ].map((item) => (
                  <div
                    key={item.field}
                    className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{item.label}</label>
                      {canManageBrands && (
                        <label className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer">
                          <Upload size={11} />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            className="hidden"
                            onChange={(e) => handleAssetUpload(item.field, e)}
                          />
                        </label>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input
                        disabled={!canManageBrands}
                        placeholder={item.placeholder}
                        value={assets[item.field] || ''}
                        onChange={(e: any) =>
                          setBrand({ ...brand, assets: { ...assets, [item.field]: e.target.value } })
                        }
                        className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-xs"
                      />
                      {assets[item.field] && canManageBrands && (
                        <button
                          type="button"
                          onClick={() => setBrand({ ...brand, assets: { ...assets, [item.field]: '' } })}
                          title="Clear"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                    {assets[item.field] && (
                      <div className={cn('h-12 rounded-lg p-1.5 border flex items-center justify-center', item.previewBg)}>
                        <img src={assets[item.field]} alt={item.label} className="max-h-full object-contain" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 3. TYPOGRAPHY & UI COMPONENTS */}
            {activeSection === 'typography' && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Heading Font</label>
                    <select
                      disabled={!canManageBrands}
                      value={typography.headingFont}
                      onChange={(e) =>
                        setBrand({ ...brand, typography: { ...typography, headingFont: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {GOOGLE_FONTS.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Body Font</label>
                    <select
                      disabled={!canManageBrands}
                      value={typography.bodyFont}
                      onChange={(e) =>
                        setBrand({ ...brand, typography: { ...typography, bodyFont: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {GOOGLE_FONTS.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Type Scale (H1 – Label)
                    </label>
                    {canManageBrands && (
                      <button
                        type="button"
                        onClick={() =>
                          setBrand({
                            ...brand,
                            typography: { ...typography, scale: { ...DEFAULT_TYPE_SCALE } },
                          })
                        }
                        className="text-[10px] font-medium text-zinc-400 hover:text-indigo-600 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {([
                      { id: 'h1', label: 'H1 · Hero Heading' },
                      { id: 'h2', label: 'H2 · Section Title' },
                      { id: 'h3', label: 'H3 · Card Title' },
                      { id: 'body', label: 'Body · Paragraph' },
                      { id: 'label', label: 'Label · Caption' },
                    ] as Array<{ id: keyof BrandTypeScale; label: string }>).map((roleMeta) => {
                      const roleStyle: BrandTextRoleStyle = typeScale[roleMeta.id];
                      const isExpanded = expandedTypeRole === roleMeta.id;
                      const updateRole = (patch: Partial<BrandTextRoleStyle>) => {
                        setBrand({
                          ...brand,
                          typography: {
                            ...typography,
                            scale: {
                              ...typeScale,
                              [roleMeta.id]: { ...roleStyle, ...patch },
                            },
                          },
                        });
                      };

                      return (
                        <div
                          key={roleMeta.id}
                          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedTypeRole(isExpanded ? null : roleMeta.id)}
                            className="w-full px-3 py-2 flex items-center justify-between text-left cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                              {roleMeta.label}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-mono text-zinc-400">
                                {roleStyle.size} · {roleStyle.weight}
                              </span>
                              <ChevronDown
                                size={12}
                                className={cn('text-zinc-400 transition-transform', isExpanded && 'rotate-180')}
                              />
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="px-3 pb-3 pt-2 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2.5 bg-white dark:bg-zinc-900">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[10px] text-zinc-500 block mb-1">Size (px)</label>
                                  <input
                                    type="number"
                                    min={9}
                                    max={64}
                                    disabled={!canManageBrands}
                                    value={parseInt(roleStyle.size, 10) || 14}
                                    onChange={(e) => updateRole({ size: `${Math.max(9, Math.min(64, Number(e.target.value) || 14))}px` })}
                                    className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] text-zinc-500 block mb-1">Weight</label>
                                  <select
                                    disabled={!canManageBrands}
                                    value={roleStyle.weight}
                                    onChange={(e) => updateRole({ weight: Number(e.target.value) })}
                                    className="w-full px-2 py-1 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none"
                                  >
                                    <option value={400}>400 Regular</option>
                                    <option value={500}>500 Medium</option>
                                    <option value={600}>600 Semibold</option>
                                    <option value={700}>700 Bold</option>
                                    <option value={800}>800 Extrabold</option>
                                  </select>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[10px] text-zinc-500 block mb-1">Line Height</label>
                                  <select
                                    disabled={!canManageBrands}
                                    value={roleStyle.lineHeight}
                                    onChange={(e) => updateRole({ lineHeight: e.target.value })}
                                    className="w-full px-2 py-1 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none"
                                  >
                                    <option value="1.1">Tight (1.1)</option>
                                    <option value="1.2">Snug (1.2)</option>
                                    <option value="1.3">Balanced (1.3)</option>
                                    <option value="1.45">Normal (1.45)</option>
                                    <option value="1.6">Relaxed (1.6)</option>
                                    <option value="1.75">Loose (1.75)</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="text-[10px] text-zinc-500 block mb-1">Case</label>
                                  <select
                                    disabled={!canManageBrands}
                                    value={roleStyle.transform || 'none'}
                                    onChange={(e) => updateRole({ transform: e.target.value as 'none' | 'uppercase' })}
                                    className="w-full px-2 py-1 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none"
                                  >
                                    <option value="none">Normal</option>
                                    <option value="uppercase">UPPERCASE</option>
                                  </select>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Spacing Density</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'compact', label: 'Compact' },
                      { id: 'medium', label: 'Standard' },
                      { id: 'spacious', label: 'Spacious' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={!canManageBrands}
                        onClick={() => setBrand({ ...brand, typography: { ...typography, fontSizeScale: s.id as any } })}
                        className={cn(
                          'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                          typography.fontSizeScale === s.id
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                        )}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Card Corners</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { value: '4px', label: 'Sharp', match: (v: string) => v === '4px' || v === '8px' },
                      { value: '12px', label: 'Rounded', match: (v: string) => v === '12px' || !v },
                      { value: '20px', label: 'Soft', match: (v: string) => v === '20px' || v === '16px' || v === '24px' },
                    ].map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        disabled={!canManageBrands}
                        onClick={() => setBrand({ ...brand, styling: { ...styling, borderRadius: r.value } })}
                        style={{ borderRadius: r.value }}
                        className={cn(
                          'py-2 border text-xs font-medium transition-all cursor-pointer',
                          r.match(styling.borderRadius)
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                        )}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Card Elevation & Border Weight */}
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Card Depth</label>
                    <div className="space-y-1">
                      {[
                        { id: 'flat', label: 'Flat' },
                        { id: 'subtle', label: 'Subtle' },
                        { id: 'elevated', label: 'Elevated' },
                      ].map((el) => (
                        <button
                          key={el.id}
                          type="button"
                          disabled={!canManageBrands}
                          onClick={() => setBrand({ ...brand, styling: { ...styling, elevation: el.id as any } })}
                          className={cn(
                            'w-full py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                            (styling.elevation || 'subtle') === el.id
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                          )}
                        >
                          {el.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Borders</label>
                    <div className="space-y-1">
                      {[
                        { id: 'subtle', label: 'Subtle (1px)' },
                        { id: 'defined', label: 'Defined (2px)' },
                      ].map((bw) => (
                        <button
                          key={bw.id}
                          type="button"
                          disabled={!canManageBrands}
                          onClick={() => setBrand({ ...brand, styling: { ...styling, borderWeight: bw.id as any } })}
                          className={cn(
                            'w-full py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                            (styling.borderWeight || 'subtle') === bw.id
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                          )}
                        >
                          {bw.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Button Shape & Fill */}
                <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Button Shape</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'square', label: 'Square', r: '2px' },
                        { id: 'rounded', label: 'Rounded', r: '10px' },
                        { id: 'pill', label: 'Pill', r: '9999px' },
                      ].map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          disabled={!canManageBrands}
                          onClick={() => setBrand({ ...brand, styling: { ...styling, buttonStyle: b.id as any } })}
                          style={{ borderRadius: b.r }}
                          className={cn(
                            'py-2 border text-xs font-medium transition-all cursor-pointer',
                            styling.buttonStyle === b.id
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                          )}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Button Fill</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'solid', label: 'Solid' },
                        { id: 'soft', label: 'Soft' },
                        { id: 'outline', label: 'Outline' },
                      ].map((bf) => (
                        <button
                          key={bf.id}
                          type="button"
                          disabled={!canManageBrands}
                          onClick={() => setBrand({ ...brand, styling: { ...styling, buttonFill: bf.id as any } })}
                          className={cn(
                            'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                            (styling.buttonFill || 'solid') === bf.id
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                          )}
                        >
                          {bf.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Form Input Style</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'outlined', label: 'Outlined' },
                        { id: 'filled', label: 'Filled' },
                        { id: 'underlined', label: 'Underline' },
                      ].map((inp) => (
                        <button
                          key={inp.id}
                          type="button"
                          disabled={!canManageBrands}
                          onClick={() => setBrand({ ...brand, styling: { ...styling, inputStyle: inp.id as any } })}
                          className={cn(
                            'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                            (styling.inputStyle || 'outlined') === inp.id
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                          )}
                        >
                          {inp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Badges & Status Pills */}
                  <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Badge Style</label>
                      <div className="grid grid-cols-3 gap-1">
                        {(['soft', 'solid', 'outline'] as const).map((bs) => (
                          <button
                            key={bs}
                            type="button"
                            disabled={!canManageBrands}
                            onClick={() => setBrand({ ...brand, styling: { ...styling, badgeStyle: bs } })}
                            className={cn(
                              'py-1.5 rounded-lg border text-[11px] font-medium capitalize cursor-pointer',
                              (styling.badgeStyle || 'soft') === bs
                                ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                            )}
                          >
                            {bs}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Badge Shape</label>
                      <div className="grid grid-cols-2 gap-1">
                        {(['pill', 'rounded'] as const).map((bsh) => (
                          <button
                            key={bsh}
                            type="button"
                            disabled={!canManageBrands}
                            onClick={() => setBrand({ ...brand, styling: { ...styling, badgeShape: bsh } })}
                            className={cn(
                              'py-1.5 rounded-lg border text-[11px] font-medium capitalize cursor-pointer',
                              (styling.badgeShape || 'pill') === bsh
                                ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                            )}
                          >
                            {bsh}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Tables & Lists (Workspace Shell) */}
                  <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Table Rows</label>
                      <div className="grid grid-cols-2 gap-1">
                        {[
                          { id: 'none', label: 'Clean' },
                          { id: 'subtle', label: 'Striped' },
                        ].map((ts) => (
                          <button
                            key={ts.id}
                            type="button"
                            disabled={!canManageBrands}
                            onClick={() => setBrand({ ...brand, styling: { ...styling, tableStriping: ts.id as any } })}
                            className={cn(
                              'py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer',
                              (styling.tableStriping || 'none') === ts.id
                                ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                            )}
                          >
                            {ts.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Button Case</label>
                      <div className="grid grid-cols-2 gap-1">
                        {[
                          { val: false, label: 'Normal' },
                          { val: true, label: 'CAPS' },
                        ].map((bc) => (
                          <button
                            key={bc.label}
                            type="button"
                            disabled={!canManageBrands}
                            onClick={() => setBrand({ ...brand, styling: { ...styling, buttonUppercase: bc.val } })}
                            className={cn(
                              'py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer',
                              Boolean(styling.buttonUppercase) === bc.val
                                ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                            )}
                          >
                            {bc.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 4. LAYOUT & DOCUMENTS */}
            {activeSection === 'layout' && (
              <div className="space-y-5">
                {/* Portal Header Controls */}
                <div className="space-y-3">
                  <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Portal &amp; Site Header</h4>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Header Layout</label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: 'top_right', label: 'Standard' },
                        { id: 'centered', label: 'Centered' },
                        { id: 'minimal', label: 'Minimal' },
                        { id: 'full_banner', label: 'Brand Banner' },
                      ].map((hl) => (
                        <button
                          key={hl.id}
                          type="button"
                          disabled={!canManageBrands}
                          onClick={() => {
                            setBrand({ ...brand, styling: { ...styling, headerLayout: hl.id as any } });
                            if (activeCanvas !== 'portal') setActiveCanvas('portal');
                          }}
                          className={cn(
                            'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                            (styling.headerLayout || 'top_right') === hl.id
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                          )}
                        >
                          {hl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Header Background</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'light', label: 'Light' },
                        { id: 'dark', label: 'Dark' },
                        { id: 'primary', label: 'Primary' },
                      ].map((hs) => (
                        <button
                          key={hs.id}
                          type="button"
                          disabled={!canManageBrands}
                          onClick={() => {
                            setBrand({ ...brand, styling: { ...styling, headerSurface: hs.id as any } });
                            if (activeCanvas !== 'portal') setActiveCanvas('portal');
                          }}
                          className={cn(
                            'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                            (styling.headerSurface || 'light') === hs.id
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                          )}
                        >
                          {hs.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Nav Link Style</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'underline', label: 'Underline' },
                        { id: 'pill', label: 'Pill' },
                        { id: 'minimal', label: 'Minimal' },
                      ].map((ns) => (
                        <button
                          key={ns.id}
                          type="button"
                          disabled={!canManageBrands}
                          onClick={() => {
                            setBrand({ ...brand, styling: { ...styling, navLinkStyle: ns.id as any } });
                            if (activeCanvas !== 'portal') setActiveCanvas('portal');
                          }}
                          className={cn(
                            'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                            (styling.navLinkStyle || 'underline') === ns.id
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                          )}
                        >
                          {ns.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sign-In Screen Layout */}
                <div className="space-y-2 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Sign-In Screen</h4>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'split', label: 'Split Brand Panel' },
                      { id: 'centered', label: 'Centered Card' },
                    ].map((ll) => (
                      <button
                        key={ll.id}
                        type="button"
                        disabled={!canManageBrands}
                        onClick={() => {
                          setBrand({ ...brand, styling: { ...styling, loginLayout: ll.id as any } });
                          setActiveCanvas('login');
                        }}
                        className={cn(
                          'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                          (styling.loginLayout || 'split') === ll.id
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                        )}
                      >
                        {ll.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Document & PDF Letterhead Controls */}
                <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Documents &amp; PDF Exports</h4>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Header Alignment</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'split', label: 'Split' },
                        { id: 'left', label: 'Left' },
                        { id: 'centered', label: 'Centered' },
                      ].map((da) => (
                        <button
                          key={da.id}
                          type="button"
                          disabled={!canManageBrands}
                          onClick={() => {
                            setBrand({ ...brand, styling: { ...styling, documentHeaderAlign: da.id as any } });
                            setActiveCanvas('letterhead');
                          }}
                          className={cn(
                            'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                            (styling.documentHeaderAlign || 'split') === da.id
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                          )}
                        >
                          {da.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      Watermark Text (Optional)
                    </label>
                    <Input
                      disabled={!canManageBrands}
                      placeholder="e.g. CONFIDENTIAL or DRAFT"
                      value={styling.documentWatermarkText || ''}
                      onChange={(e: any) =>
                        setBrand({ ...brand, styling: { ...styling, documentWatermarkText: e.target.value } })
                      }
                      className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      Registered Footer Line
                    </label>
                    <Input
                      disabled={!canManageBrands}
                      placeholder="e.g. ABN 12 345 678 901 · Sydney, Australia"
                      value={styling.documentFooterText || ''}
                      onChange={(e: any) =>
                        setBrand({ ...brand, styling: { ...styling, documentFooterText: e.target.value } })
                      }
                      className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 5. VOICE & TONE */}
            {activeSection === 'voice' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Tone of Voice</label>
                  <Input
                    disabled={!canManageBrands}
                    placeholder="e.g. Clear, warm, and professional"
                    value={voice.tone || ''}
                    onChange={(e: any) => setBrand({ ...brand, voiceAndTone: { ...voice, tone: e.target.value } })}
                    className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Tagline</label>
                  <Input
                    disabled={!canManageBrands}
                    placeholder="e.g. Trusted service for growing teams"
                    value={voice.tagline || ''}
                    onChange={(e: any) => setBrand({ ...brand, voiceAndTone: { ...voice, tagline: e.target.value } })}
                    className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Target Audience</label>
                  <Input
                    disabled={!canManageBrands}
                    placeholder="e.g. Operations managers & customers"
                    value={voice.audiencePersona || ''}
                    onChange={(e: any) =>
                      setBrand({ ...brand, voiceAndTone: { ...voice, audiencePersona: e.target.value } })
                    }
                    className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    About Your Organisation
                  </label>
                  <textarea
                    disabled={!canManageBrands}
                    rows={3}
                    placeholder="Short description used on portals and summaries..."
                    value={voice.boilerplate || ''}
                    onChange={(e) => setBrand({ ...brand, voiceAndTone: { ...voice, boilerplate: e.target.value } })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Words to Avoid</label>
                  {canManageBrands && (
                    <div className="flex gap-1.5">
                      <Input
                        placeholder="Add word + Enter"
                        value={newAvoidWord}
                        onChange={(e: any) => setNewAvoidWord(e.target.value)}
                        onKeyDown={(e: any) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            handleAddAvoidWord();
                          }
                        }}
                        className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
                      />
                      <Button
                        onClick={handleAddAvoidWord}
                        disabled={!newAvoidWord.trim()}
                        className="bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-2.5 rounded-xl shrink-0 cursor-pointer"
                      >
                        <Plus size={14} />
                      </Button>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {(voice.prohibitedWords || []).length === 0 ? (
                      <span className="text-[11px] text-zinc-400">None configured.</span>
                    ) : (
                      (voice.prohibitedWords || []).map((w) => (
                        <span
                          key={w}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700"
                        >
                          {w}
                          {canManageBrands && (
                            <button
                              type="button"
                              onClick={() => handleRemoveAvoidWord(w)}
                              className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                            >
                              <X size={10} />
                            </button>
                          )}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {/* Live AI Brand Voice Tester */}
                <div className="space-y-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-1.5">
                    <Sparkles size={13} className="text-indigo-600 dark:text-indigo-400" />
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Test Your Brand Voice</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Paste a rough sentence to see Aurora AI rewrite it using your tone and avoided words.
                  </p>
                  <textarea
                    rows={2}
                    value={voiceSampleInput}
                    onChange={(e) => setVoiceSampleInput(e.target.value)}
                    placeholder="Enter a rough sentence to test..."
                    className="w-full px-3 py-2 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <Button
                    onClick={handleTestBrandVoice}
                    loading={isTestingVoice}
                    disabled={!voiceSampleInput.trim()}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium py-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Wand2 size={13} />
                    <span>Test Voice Rewrite</span>
                  </Button>

                  {voiceTestResult && (
                    <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 space-y-2">
                      <p className="text-xs text-zinc-800 dark:text-zinc-100 leading-relaxed">
                        "{voiceTestResult.rewritten}"
                      </p>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{voiceTestResult.notes}</p>
                      {voiceTestResult.flaggedWords.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-1">
                          <span className="text-[10px] font-medium text-amber-700 dark:text-amber-400">Avoided words caught:</span>
                          {voiceTestResult.flaggedWords.map((fw) => (
                            <span
                              key={fw}
                              className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-medium"
                            >
                              {fw}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 6. EMAIL & LINKS */}
            {activeSection === 'email' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Signature Layout</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'standard', label: 'Standard' },
                      { id: 'compact', label: 'Compact' },
                      { id: 'executive', label: 'Executive' },
                    ].map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        disabled={!canManageBrands}
                        onClick={() => setBrand({ ...brand, emailDefaults: { ...email, signatureTemplate: tpl.id } })}
                        className={cn(
                          'py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                          (email.signatureTemplate || 'standard') === tpl.id
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-950/60'
                        )}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Website URL</label>
                  <Input
                    disabled={!canManageBrands}
                    placeholder="https://company.com"
                    value={email.socialLinks?.website || ''}
                    onChange={(e: any) =>
                      setBrand({
                        ...brand,
                        emailDefaults: { ...email, socialLinks: { ...email.socialLinks, website: e.target.value } },
                      })
                    }
                    className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">LinkedIn URL</label>
                  <Input
                    disabled={!canManageBrands}
                    placeholder="https://linkedin.com/company/..."
                    value={email.socialLinks?.linkedin || ''}
                    onChange={(e: any) =>
                      setBrand({
                        ...brand,
                        emailDefaults: { ...email, socialLinks: { ...email.socialLinks, linkedin: e.target.value } },
                      })
                    }
                    className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    Confidentiality Notice
                  </label>
                  <textarea
                    disabled={!canManageBrands}
                    rows={3}
                    placeholder="This message is confidential..."
                    value={email.disclaimer || ''}
                    onChange={(e) => setBrand({ ...brand, emailDefaults: { ...email, disclaimer: e.target.value } })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {!draftMode && !isNewBrand && canManageBrands && (
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
                    <Button
                      onClick={handleSyncSignature}
                      loading={isSyncingSignature}
                      className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium py-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw size={13} />
                      <span>Sync to Inbox Signatures</span>
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* 7. WHERE USED */}
            {activeSection === 'usage' && !draftMode && !isNewBrand && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Connected sites, reports, and inbox signatures.
                  </p>
                  <button
                    type="button"
                    onClick={() => loadUsage(brand.id)}
                    className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    title="Refresh"
                  >
                    <RefreshCw size={13} className={loadingUsage ? 'animate-spin' : ''} />
                  </button>
                </div>

                {loadingUsage ? (
                  <div className="space-y-2.5">
                    {[1, 2].map((i) => (
                      <div key={i} className="h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
                    ))}
                  </div>
                ) : !usage ? (
                  <div className="text-xs text-zinc-500">Unable to load usage data.</div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                        <div className="text-[10px] text-zinc-500">Assigned Sites</div>
                        <div className="text-base font-bold mt-0.5">{usage.sites.length}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                        <div className="text-[10px] text-zinc-500">Default Inherited</div>
                        <div className="text-base font-bold mt-0.5">
                          {usage.inheritedSitesCount + usage.reportsCount}
                        </div>
                      </div>
                    </div>

                    {usage.sites.length === 0 ? (
                      <p className="text-xs text-zinc-500 p-3 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
                        No sites are explicitly pinned to this brand.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {usage.sites.map((site) => (
                          <div
                            key={site.id}
                            className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{site.name}</div>
                              <div className="text-[10px] text-zinc-400 truncate">{site.domain || site.status}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => navigate(`/workspace/settings/site-builder?siteId=${site.id}`)}
                              className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                            >
                              Open
                            </button>
                          </div>
                        ))}

                        {canManageBrands && brandKits.length > 1 && (
                          <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 space-y-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                              <ArrowRightLeft size={12} />
                              <span>Reassign Sites</span>
                            </div>
                            <select
                              value={reassignTargetId}
                              onChange={(e) => setReassignTargetId(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                            >
                              <option value="">Choose target brand...</option>
                              {brandKits
                                .filter((b) => b.id !== brand.id)
                                .map((b) => (
                                  <option key={b.id} value={b.id}>{b.name}</option>
                                ))}
                            </select>
                            <Button
                              onClick={handleReassignSites}
                              disabled={!reassignTargetId || isReassigning}
                              loading={isReassigning}
                              className="w-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium py-1.5 rounded-lg cursor-pointer"
                            >
                              Move Connected Sites
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.aside>

        {/* Unified Docked AI Assistant Sidebar (Exact Module Studio Pattern) */}
        <StudioAICopilotDrawer
          isOpen={isAICopilotOpen}
          onClose={() => setIsAICopilotOpen(false)}
          entityContext={brandAIContext}
        />
      </div>

      {/* Modal: Export Brand Tokens & Guidelines */}
      {brand && (
        <BrandExportModal isOpen={showExportModal} onClose={() => setShowExportModal(false)} brand={brand} />
      )}

      {/* Modal: Import Brand from Website URL */}
      <AuroraModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        className="max-w-md max-h-[88vh]"
      >
        <AuroraModalHeader
          title="Import from Website"
          subtitle="Extract your logo, favicon, and primary colours directly from your public website."
          icon={<Globe size={18} />}
          tone="indigo"
          onClose={() => setShowImportModal(false)}
        />

        <div className="p-6 flex-1 overflow-y-auto space-y-3">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Website URL</label>
          <Input
            placeholder="https://yourcompany.com"
            value={importUrl}
            onChange={(e: any) => setImportUrl(e.target.value)}
            onKeyDown={(e: any) => e.key === 'Enter' && handleImportFromWebsite()}
            className="bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-xs"
            autoFocus
          />
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            We read public metadata, icons, and theme colours. You can review and adjust everything before saving.
          </p>
        </div>

        <AuroraModalFooter>
          <button type="button" onClick={() => setShowImportModal(false)} className={AURORA_MODAL_CANCEL_BTN}>
            Cancel
          </button>
          <Button onClick={handleImportFromWebsite} loading={isImportingUrl} className={AURORA_MODAL_PRIMARY_BTN}>
            <Globe className="w-4 h-4" /> Import Brand
          </Button>
        </AuroraModalFooter>
      </AuroraModal>

      {/* Modal: Logo Studio */}
      {brand && (
        <LogoStudioModal
          isOpen={isLogoStudioOpen}
          onClose={() => setIsLogoStudioOpen(false)}
          brandName={brand.name}
          colors={colors}
          currentAssets={brand.assets}
          onApplyAssets={(newAssets) => {
            setBrand({
              ...brand,
              assets: { ...brand.assets, ...newAssets },
            });
          }}
        />
      )}

      {/* Unsaved Changes Guard Modal */}
      {!draftMode && showUnsavedConfirm && (
        <UnsavedChangesModal
          isOpen={showUnsavedConfirm}
          entityName="brand"
          isSaving={isSaving}
          onSaveAndExit={async () => {
            const ok = await handleSave();
            if (ok) {
              setShowUnsavedConfirm(false);
              triggerExit(performBack);
            }
          }}
          onDiscardAndExit={() => {
            setShowUnsavedConfirm(false);
            triggerExit(performBack);
          }}
          onCancel={() => setShowUnsavedConfirm(false)}
        />
      )}
    </div>
  );

  if (draftMode) {
    return studioContent;
  }

  return (
    <BuilderOverlayShell
      isOpen={isVisible}
      onBackdropClick={requestExit}
      onEscape={showUnsavedConfirm ? undefined : requestExit}
      onExitComplete={handleExitComplete}
      loaderLabel="Loading Brand Studio..."
      loaderIcon={Palette}
      isLoading={kitsLoading || !brand}
    >
      {studioContent}
    </BuilderOverlayShell>
  );
};

export default BrandStudioPage;
