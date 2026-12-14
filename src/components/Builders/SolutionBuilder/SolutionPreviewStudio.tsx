import React, { useState } from 'react';
import { 
  GitBranch, 
  ChevronDown, 
  Check, 
  FileText, 
  Layers, 
  ArrowRight,
  Sparkles,
  PanelRightClose,
  ArrowLeft,
  BarChart2,
  Globe,
  CheckCircle2,
  BookOpen,
  Copy,
  HardDrive,
  Trash2,
  Maximize2,
  Zap,
  Plug,
  ShieldCheck,
  Send,
  X,
  Bot,
  Cpu,
  Wrench,
  Shield,
  Key,
  Target,
  TrendingUp,
  Mail,
  Palette,
  Search,
  SlidersHorizontal,
  Filter,
  Code,
  Type,
  ListOrdered,
  Database
} from 'lucide-react';
import { SolutionArtifact, SavedNote } from '../../../types/solutions';
import { DrivePickerModal } from '../../Drive/DrivePickerModal';
import { DriveService, convertMarkdownToDocumentHtml } from '../../../services/driveService';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';


export interface SolutionPreviewStudioProps {
  artifacts: SolutionArtifact[];
  activeArtifactId?: string;
  onSelectArtifact: (id: string) => void;
  onConvertToSource?: (name: string, content: string) => void;
  savedNotes?: SavedNote[];
  onDeleteNote?: (id: string) => void;
  onToggleCollapse?: () => void;
  onPromptRefine?: (promptText: string) => void;
  isApproved?: boolean;
  onApproveDesign?: () => void;
}

export const SolutionPreviewStudio: React.FC<SolutionPreviewStudioProps> = ({
  artifacts,
  activeArtifactId,
  onSelectArtifact,
  onConvertToSource,
  savedNotes = [],
  onDeleteNote,
  onToggleCollapse,
  onPromptRefine,
  isApproved = false,
  onApproveDesign
}) => {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'grid' | 'detail'>('grid');
  const [selectedArtifactIdState, setSelectedArtifactIdState] = useState<string | null>(activeArtifactId || null);
  const [tierDropdownValue, setTierDropdownValue] = useState('Standard Support');

  const [isTierOpen, setIsTierOpen] = useState(false);
  const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false);
  const [isFullModalOpen, setIsFullModalOpen] = useState(false);
  const [floatingPrompt, setFloatingPrompt] = useState('');

  const activeArtifact = artifacts.find(a => a.id === (selectedArtifactIdState || activeArtifactId)) || artifacts[0];

  const handleSaveToDrive = (driveType: any, folderId: string | null, folderName: string) => {
    if (!activeArtifact) return;

    const markdown = activeArtifact.content?.markdown || activeArtifact.content?.text || JSON.stringify(activeArtifact.content, null, 2);
    const htmlContent = convertMarkdownToDocumentHtml(markdown);
    const docName = `${activeArtifact.name}.docx`;

    DriveService.saveDocument(
      null,
      docName,
      htmlContent,
      driveType,
      folderId,
      'Lead Solution Architect'
    );

    setIsDrivePickerOpen(false);
    toast.success(`Saved "${docName}" to Aurora Drive in folder "${folderName}"!`);
  };


  const handleTileClick = (artId: string) => {
    setSelectedArtifactIdState(artId);
    onSelectArtifact(artId);
    setViewMode('detail');
  };

  const handleOpenFullModal = (artId?: string) => {
    if (artId) {
      setSelectedArtifactIdState(artId);
      onSelectArtifact(artId);
    }
    setIsFullModalOpen(true);
  };

  const handleSendFloatingPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!floatingPrompt.trim()) return;
    const promptText = `Refine artifact "${activeArtifact?.name}": ${floatingPrompt}`;
    if (onPromptRefine) {
      onPromptRefine(promptText);
    } else {
      toast.info(`Prompt sent: ${promptText}`);
    }
    setFloatingPrompt('');
  };

  const handleOpenDedicatedBuilder = () => {
    if (!activeArtifact) return;
    const navState = { state: { draftArtifact: activeArtifact } };
    switch (activeArtifact.type) {
      case 'FORM':
        navigate('/workspace/settings/platform-modules/forms-library', navState);
        break;
      case 'WORKFLOW':
        navigate('/workspace/settings/platform-modules/workflows-library', navState);
        break;
      case 'NAVIGATION':
        navigate('/workspace/settings/navigation', navState);
        break;
      case 'MODULE':
        navigate('/workspace/settings/platform-modules', navState);
        break;
      case 'AUTOMATION':
        navigate('/workspace/settings/platform-modules/automation-management', navState);
        break;
      case 'INTEGRATION':
        navigate('/workspace/settings/platform-modules/integration-management', navState);
        break;
      case 'VALIDATION':
        navigate('/workspace/settings/platform-modules/validations-library', navState);
        break;
      case 'REPORT':
        navigate('/workspace/settings/platform-modules/report-management', navState);
        break;
      case 'METRIC':
      case 'KPI' as any:
        navigate('/workspace/settings/platform-modules/kpi-management', navState);
        break;
      case 'SITE':
        navigate('/workspace/settings/platform-modules/sites', navState);
        break;
      case 'PAGE':
        navigate('/workspace/settings/pages', navState);
        break;
      case 'CONTENT':
      case 'TEMPLATE':
        navigate('/workspace/settings/platform-modules/document-generation', navState);
        break;
      case 'PERMISSION':
        navigate('/workspace/settings/workforce?tab=groups', navState);
        break;
      case 'AGENT':
        navigate('/workspace/settings/platform-modules/agents-library', navState);
        break;
      case 'BRAND':
        navigate('/workspace/settings/brand-builder', navState);
        break;
      case 'SEARCH':
        navigate('/workspace/settings/platform-modules/searches-library', navState);
        break;
      case 'QUEUE':
        navigate('/workspace/settings/platform-modules/queues-management', navState);
        break;
      case 'QUERY':
        navigate('/workspace/settings/platform-modules/queries-library', navState);
        break;
      default:
        toast.info(`Opening ${activeArtifact.name} in dedicated builder...`);
        break;
    }
  };


  const getArtifactTileTheme = (art: SolutionArtifact) => {
    switch (art.type) {
      case 'QUEUE':
        return {
          bg: 'bg-amber-500/10 dark:bg-amber-500/15',
          border: 'border-amber-500/30 hover:border-amber-500/60',
          text: 'text-amber-600 dark:text-amber-400',
          badge: 'bg-amber-500/20 text-amber-500',
          icon: ListOrdered,
          badgeLabel: 'QUEUE',
          categoryLabel: 'Work Queues & SLA Routing'
        };
      case 'QUERY':
        return {
          bg: 'bg-blue-500/10 dark:bg-blue-500/15',
          border: 'border-blue-500/30 hover:border-blue-500/60',
          text: 'text-blue-600 dark:text-blue-400',
          badge: 'bg-blue-500/20 text-blue-500',
          icon: Database,
          badgeLabel: 'SQL QUERY',
          categoryLabel: 'Visual Query & Dataset Studio'
        };
      case 'BRAND':
        return {
          bg: 'bg-pink-500/10 dark:bg-pink-500/15',
          border: 'border-pink-500/30 hover:border-pink-500/60',
          text: 'text-pink-600 dark:text-pink-400',
          badge: 'bg-pink-500/20 text-pink-500',
          icon: Palette,
          badgeLabel: 'BRAND KIT',
          categoryLabel: 'Brand & Identity Design System'
        };
      case 'SEARCH':
        return {
          bg: 'bg-cyan-500/10 dark:bg-cyan-500/15',
          border: 'border-cyan-500/30 hover:border-cyan-500/60',
          text: 'text-cyan-600 dark:text-cyan-400',
          badge: 'bg-cyan-500/20 text-cyan-500',
          icon: Search,
          badgeLabel: 'SAVED SEARCH',
          categoryLabel: 'Federated Searches Studio'
        };
      case 'AGENT':
        return {
          bg: 'bg-violet-500/10 dark:bg-violet-500/15',
          border: 'border-violet-500/30 hover:border-violet-500/60',
          text: 'text-violet-600 dark:text-violet-400',
          badge: 'bg-violet-500/20 text-violet-500',
          icon: Bot,
          badgeLabel: 'AI AGENT',
          categoryLabel: 'Digital Coworker & Copilot'
        };
      case 'METRIC':
      case 'KPI':
        return {
          bg: 'bg-emerald-500/10 dark:bg-emerald-500/15',
          border: 'border-emerald-500/30 hover:border-emerald-500/60',
          text: 'text-emerald-600 dark:text-emerald-400',
          badge: 'bg-emerald-500/20 text-emerald-500',
          icon: Target,
          badgeLabel: 'METRIC / KPI',
          categoryLabel: 'Semantic Metrics Studio'
        };
      case 'CONTENT':
      case 'TEMPLATE':
        return {
          bg: 'bg-purple-500/10 dark:bg-purple-500/15',
          border: 'border-purple-500/30 hover:border-purple-500/60',
          text: 'text-purple-600 dark:text-purple-400',
          badge: 'bg-purple-500/20 text-purple-500',
          icon: FileText,
          badgeLabel: 'CONTENT / DOC',
          categoryLabel: 'Content & Document Studio'
        };
      case 'PERMISSION':
        return {
          bg: 'bg-rose-500/10 dark:bg-rose-500/15',
          border: 'border-rose-500/30 hover:border-rose-500/60',
          text: 'text-rose-600 dark:text-rose-400',
          badge: 'bg-rose-500/20 text-rose-500',
          icon: ShieldCheck,
          badgeLabel: 'ROLES & RBAC',
          categoryLabel: 'Roles & Permissions Matrix'
        };
      case 'FORM':
        return {
          bg: 'bg-purple-500/10 dark:bg-purple-500/15',
          border: 'border-purple-500/30 hover:border-purple-500/60',
          text: 'text-purple-600 dark:text-purple-400',
          badge: 'bg-purple-500/20 text-purple-500',
          icon: FileText,
          badgeLabel: 'FORM',
          categoryLabel: 'Interactive Form Studio'
        };
      case 'WORKFLOW':
        return {
          bg: 'bg-emerald-500/10 dark:bg-emerald-500/15',
          border: 'border-emerald-500/30 hover:border-emerald-500/60',
          text: 'text-emerald-600 dark:text-emerald-400',
          badge: 'bg-emerald-500/20 text-emerald-500',
          icon: GitBranch,
          badgeLabel: 'WORKFLOW',
          categoryLabel: 'Visual Workflow Studio'
        };
      case 'MODULE':
        return {
          bg: 'bg-blue-500/10 dark:bg-blue-500/15',
          border: 'border-blue-500/30 hover:border-blue-500/60',
          text: 'text-blue-600 dark:text-blue-400',
          badge: 'bg-blue-500/20 text-blue-500',
          icon: Layers,
          badgeLabel: 'MODULE',
          categoryLabel: 'Data Module Schema'
        };
      case 'NAVIGATION':
        return {
          bg: 'bg-teal-500/10 dark:bg-teal-500/15',
          border: 'border-teal-500/30 hover:border-teal-500/60',
          text: 'text-teal-600 dark:text-teal-400',
          badge: 'bg-teal-500/20 text-teal-500',
          icon: Globe,
          badgeLabel: 'NAVIGATION',
          categoryLabel: 'Navigation Tree Builder'
        };
      case 'AUTOMATION':
        return {
          bg: 'bg-amber-500/10 dark:bg-amber-500/15',
          border: 'border-amber-500/30 hover:border-amber-500/60',
          text: 'text-amber-600 dark:text-amber-400',
          badge: 'bg-amber-500/20 text-amber-500',
          icon: Zap,
          badgeLabel: 'AUTOMATION',
          categoryLabel: 'Automation Rules Builder'
        };
      case 'INTEGRATION':
      case 'API':
        return {
          bg: 'bg-rose-500/10 dark:bg-rose-500/15',
          border: 'border-rose-500/30 hover:border-rose-500/60',
          text: 'text-rose-600 dark:text-rose-400',
          badge: 'bg-rose-500/20 text-rose-500',
          icon: Plug,
          badgeLabel: 'API CONNECTOR',
          categoryLabel: 'Integration & API Connector'
        };
      case 'VALIDATION':
        return {
          bg: 'bg-sky-500/10 dark:bg-sky-500/15',
          border: 'border-sky-500/30 hover:border-sky-500/60',
          text: 'text-sky-600 dark:text-sky-400',
          badge: 'bg-sky-500/20 text-sky-500',
          icon: ShieldCheck,
          badgeLabel: 'VALIDATION',
          categoryLabel: 'Validation Rules Builder'
        };
      case 'REPORT':
        return {
          bg: 'bg-indigo-500/10 dark:bg-indigo-500/15',
          border: 'border-indigo-500/30 hover:border-indigo-500/60',
          text: 'text-indigo-600 dark:text-indigo-400',
          badge: 'bg-indigo-500/20 text-indigo-500',
          icon: BarChart2,
          badgeLabel: 'REPORT',
          categoryLabel: 'Reports & Analytics Builder'
        };
      case 'SITE':
        return {
          bg: 'bg-teal-500/10 dark:bg-teal-500/15',
          border: 'border-teal-500/30 hover:border-teal-500/60',
          text: 'text-teal-600 dark:text-teal-400',
          badge: 'bg-teal-500/20 text-teal-500',
          icon: Globe,
          badgeLabel: 'PORTAL',
          categoryLabel: 'Sites & Portal Builder'
        };

      case 'GLOBAL_LIST':
        return {
          bg: 'bg-amber-500/10 dark:bg-amber-500/15',
          border: 'border-amber-500/30 hover:border-amber-500/60',
          text: 'text-amber-600 dark:text-amber-400',
          badge: 'bg-amber-500/20 text-amber-500',
          icon: CheckCircle2,
          badgeLabel: 'PICKLIST',
          categoryLabel: 'Global Picklists Registry'
        };
      case 'PAGE':
        return {
          bg: 'bg-gradient-to-br from-indigo-500/15 via-purple-500/10 to-emerald-500/15',
          border: 'border-indigo-500/40 hover:border-indigo-500/80 ring-1 ring-indigo-500/20',
          text: 'text-indigo-600 dark:text-indigo-400',
          badge: 'bg-indigo-500/20 text-indigo-500 font-black',
          icon: BookOpen,
          badgeLabel: 'SOLUTION DESIGN',
          categoryLabel: 'Architecture & Vision Plan'
        };
      default:
        return {
          bg: 'bg-zinc-500/10 dark:bg-zinc-500/15',
          border: 'border-zinc-500/30 hover:border-zinc-500/60',
          text: 'text-zinc-600 dark:text-zinc-400',
          badge: 'bg-zinc-500/20 text-zinc-500',
          icon: Sparkles,
          badgeLabel: 'ARTIFACT',
          categoryLabel: 'Solution Artifact'
        };
    }
  };

  /* Render Custom Interactive Preview Viewports for all 12 Builders */
  const renderArtifactBodyContent = (art: SolutionArtifact, isFullscreen = false) => {
    if (!art) return null;

    switch (art.type) {
      case 'BRAND': {
        /* BRAND KIT & DESIGN SYSTEM PREVIEW */
        const brand = art.content || {};
        const colors = brand.colors || {
          primary: '#4f46e5',
          secondary: '#0f172a',
          accent: '#f59e0b',
          background: '#f8fafc',
          surface: '#ffffff',
          text: '#0f172a',
          muted: '#64748b',
          border: '#e2e8f0',
          chartPalette: ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6']
        };
        const typography = brand.typography || {
          headingFont: 'Inter, sans-serif',
          bodyFont: 'Inter, sans-serif',
          monoFont: 'JetBrains Mono, monospace',
          fontSizeScale: 'medium'
        };
        const styling = brand.styling || {
          borderRadius: '16px',
          buttonStyle: 'rounded',
          elevation: 'subtle',
          headerLayout: 'top_right',
          navLinkStyle: 'pill'
        };
        const voiceAndTone = brand.voiceAndTone || {
          tone: 'Professional & Authoritative',
          tagline: 'Operational Excellence & Trust',
          boilerplate: 'Official enterprise platform portal powered by Aurora.',
          audiencePersona: 'Public citizens, enterprise reviewers, and operations stakeholders'
        };
        const emailDefaults = brand.emailDefaults || {
          signatureTemplate: 'Official Administration Team | Aurora Platform',
          disclaimer: 'This electronic transmission is intended solely for official communications.'
        };

        const colorList = [
          { key: 'Primary', value: colors.primary, desc: 'Brand accent & actions' },
          { key: 'Secondary', value: colors.secondary, desc: 'Headers & strong elements' },
          { key: 'Accent', value: colors.accent, desc: 'Highlights & alerts' },
          { key: 'Background', value: colors.background, desc: 'Page backdrop' },
          { key: 'Surface', value: colors.surface, desc: 'Cards & containers' },
          { key: 'Text', value: colors.text, desc: 'Primary typography' },
          { key: 'Muted', value: colors.muted, desc: 'Subtext & captions' },
          { key: 'Border', value: colors.border, desc: 'Dividers & strokes' }
        ];

        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-pink-500/30 rounded-3xl p-6 shadow-2xl space-y-6 ${isFullscreen ? 'max-w-6xl mx-auto' : ''}`}>
            {/* Header Banner */}
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-pink-500/20 to-rose-500/20 text-pink-500 border border-pink-500/30 shadow-inner">
                  <Palette size={24} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>{art.name}</span>
                    </h3>
                    <span className="px-2.5 py-0.5 text-[10px] font-black uppercase rounded-full bg-pink-500/10 text-pink-500 border border-pink-500/20">
                      {brand.slug || 'brand-kit'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 font-medium mt-0.5">
                    {art.description || 'Corporate visual identity system, color tokens, typography scales, and UI styling'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenDedicatedBuilder}
                  className="px-3.5 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs shadow-md shadow-pink-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Open in Brand Studio"
                >
                  <Palette size={14} />
                  <span>Open in Brand Studio</span>
                  <ArrowRight size={13} />
                </button>

                <button
                  onClick={() => {
                    const jsonStr = JSON.stringify(brand, null, 2);
                    navigator.clipboard.writeText(jsonStr);
                    toast.success('Brand tokens JSON copied to clipboard!');
                  }}
                  className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Copy Brand JSON"
                >
                  <Copy size={14} />
                </button>
              </div>
            </div>

            {/* Color Palette Swatches */}
            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Palette size={13} className="text-pink-500" />
                <span>Color Tokens &amp; Theme Palette</span>
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {colorList.map((c, idx) => (
                  <div key={idx} className="p-3 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 flex items-center gap-3 shadow-xs">
                    <div
                      className="w-8 h-8 rounded-xl border border-black/10 dark:border-white/10 shadow-sm shrink-0"
                      style={{ backgroundColor: c.value }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold text-zinc-900 dark:text-white">{c.key}</span>
                        <span className="text-[9px] font-mono font-bold text-zinc-400">{c.value}</span>
                      </div>
                      <p className="text-[9.5px] text-zinc-500 truncate mt-0.5">{c.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Data Visualization Chart Ribbon */}
              {Array.isArray(colors.chartPalette) && colors.chartPalette.length > 0 && (
                <div className="p-3 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-3">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 shrink-0">Chart Data Palette:</span>
                  <div className="flex items-center gap-1.5 flex-1 overflow-x-auto py-0.5">
                    {colors.chartPalette.map((hex: string, idx: number) => (
                      <div
                        key={idx}
                        className="h-6 flex-1 min-w-[32px] rounded-lg shadow-xs flex items-center justify-center text-[8.5px] font-mono font-black text-white/90"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      >
                        {hex}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Typography & UI Styling Showcase */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Typography Preview */}
              <div className="p-5 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Type size={13} className="text-indigo-500" />
                    <span>Typography Hierarchy</span>
                  </h4>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                    Scale: {typography.fontSizeScale || 'medium'}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="pb-2 border-b border-zinc-200/60 dark:border-zinc-800/60">
                    <span className="text-[10px] font-bold text-zinc-400 font-mono">Headings • {typography.headingFont}</span>
                    <h3 className="text-lg font-black text-zinc-900 dark:text-white tracking-tight mt-0.5" style={{ fontFamily: typography.headingFont }}>
                      {voiceAndTone.tagline || 'Excellence in Enterprise Solutions'}
                    </h3>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-zinc-400 font-mono">Body • {typography.bodyFont}</span>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed font-medium mt-0.5" style={{ fontFamily: typography.bodyFont }}>
                      {voiceAndTone.boilerplate || 'Empowering multi-module operational continuity and rapid system deployment across enterprise tenant domains.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* UI Component Styling Preview */}
              <div className="p-5 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <SlidersHorizontal size={13} className="text-pink-500" />
                    <span>UI Styling &amp; Controls</span>
                  </h4>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-pink-500/10 text-pink-500 border border-pink-500/20">
                    Radius: {styling.borderRadius || '16px'}
                  </span>
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      style={{
                        backgroundColor: colors.primary,
                        borderRadius: styling.buttonStyle === 'pill' ? '9999px' : styling.borderRadius || '16px'
                      }}
                      className="px-4 py-2 text-white font-bold text-xs shadow-md cursor-pointer hover:opacity-95 transition-opacity"
                    >
                      Primary Action Button
                    </button>
                    <button
                      type="button"
                      style={{
                        borderColor: colors.border,
                        borderRadius: styling.buttonStyle === 'pill' ? '9999px' : styling.borderRadius || '16px'
                      }}
                      className="px-4 py-2 border bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 font-bold text-xs shadow-xs"
                    >
                      Secondary Control
                    </button>
                  </div>

                  <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-zinc-700 dark:text-zinc-300">Tone &amp; Demeanor:</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 font-bold text-[10px]">
                      {voiceAndTone.tone || 'Professional & Reassuring'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Voice, Persona & Email Defaults */}
            <div className="p-4 bg-gradient-to-r from-pink-500/10 via-purple-500/5 to-indigo-500/10 rounded-2xl border border-pink-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-pink-600 dark:text-pink-400">Official Notice Signature &amp; Footer</span>
                <p className="text-xs font-bold text-zinc-900 dark:text-white">
                  {emailDefaults.signatureTemplate || 'Official Registry Team • Powered by Aurora Platform'}
                </p>
                <p className="text-[10.5px] text-zinc-500 font-medium">
                  {emailDefaults.disclaimer || 'Confidential and official enterprise transmission.'}
                </p>
              </div>

              <span className="px-3 py-1 rounded-xl bg-white dark:bg-zinc-900 border border-pink-500/30 text-pink-600 dark:text-pink-400 text-xs font-black shadow-xs shrink-0">
                DEFAULT BRAND KIT
              </span>
            </div>
          </div>
        );
      }

      case 'SEARCH': {
        /* FEDERATED SAVED SEARCH & DISCOVERY PREVIEW */
        const search = art.content || {};
        const searchConfig = search.searchConfig || {
          defaultLayout: 'table',
          pageSize: 15,
          allowExport: true,
          exposedControls: [
            { id: 'c1', parameterName: 'keyword', fieldKey: 'title', label: 'Keyword Search', controlType: 'text', placeholder: 'Filter by title, reference, or description...' },
            { id: 'c2', parameterName: 'status', fieldKey: 'status', label: 'Status Filter', controlType: 'status' },
            { id: 'c3', parameterName: 'dateRange', fieldKey: 'created_at', label: 'Date Window', controlType: 'date_preset' }
          ]
        };
        const exposedControls = Array.isArray(searchConfig.exposedControls) ? searchConfig.exposedControls : [];
        const columns = Array.isArray(search.columnsConfig) && search.columnsConfig.length > 0
          ? search.columnsConfig
          : [
              { key: 'title', label: 'Record Title / Subject', visible: true, sortable: true },
              { key: 'status', label: 'Status', visible: true, sortable: true },
              { key: 'module_name', label: 'Module', visible: true, sortable: false },
              { key: 'assignee_id', label: 'Assignee', visible: true, sortable: false },
              { key: 'created_at', label: 'Created Date', visible: true, sortable: true }
            ];

        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-cyan-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-6xl mx-auto' : ''}`}>
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-teal-500/20 text-cyan-500 border border-cyan-500/30 shadow-inner">
                  <Search size={24} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>{art.name}</span>
                    </h3>
                    <span className="px-2.5 py-0.5 text-[10px] font-black uppercase rounded-full bg-cyan-500/10 text-cyan-500 border border-cyan-500/20">
                      {search.scopeType || 'MULTI_MODULE'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 font-medium mt-0.5">
                    {art.description || 'Federated cross-module search definition with parameterized filter controls and result schemas'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenDedicatedBuilder}
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs shadow-md shadow-cyan-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Open in Searches Studio"
                >
                  <Search size={14} />
                  <span>Open in Searches Studio</span>
                  <ArrowRight size={13} />
                </button>

                <button
                  onClick={() => {
                    const sqlStr = search.sql || 'SELECT * FROM records;';
                    navigator.clipboard.writeText(sqlStr);
                    toast.success('Search SQL copied to clipboard!');
                  }}
                  className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Copy Search SQL"
                >
                  <Code size={14} />
                </button>
              </div>
            </div>

            {/* Interactive Search Controls Bar Mockup */}
            <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Filter size={12} className="text-cyan-500" />
                  <span>Live Search &amp; Filter Controls ({exposedControls.length} Active Controls)</span>
                </span>
                <span className="text-[10px] text-cyan-500 font-bold">Instant Search Enabled</span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                  <input
                    type="text"
                    readOnly
                    value=""
                    placeholder={exposedControls[0]?.placeholder || 'Search by record key, title, or keywords...'}
                    className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl py-2 pl-9 pr-3 text-xs text-zinc-800 dark:text-zinc-200"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <div className="px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
                    <span className="text-zinc-400">Status:</span>
                    <span className="text-cyan-500 font-bold">All Statuses</span>
                    <ChevronDown size={13} className="text-zinc-400" />
                  </div>

                  <div className="px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
                    <span className="text-zinc-400">Date:</span>
                    <span>Last 30 Days</span>
                    <ChevronDown size={13} className="text-zinc-400" />
                  </div>
                </div>
              </div>
            </div>

            {/* Results Grid Data Table Mockup */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400">
                  Query Projection Viewport ({searchConfig.defaultLayout || 'table'} layout)
                </h4>
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-zinc-400">
                  <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">Page Size: {searchConfig.pageSize || 15}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500">Export Allowed</span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
                <table className="w-full text-left text-xs font-sans">
                  <thead className="bg-zinc-100 dark:bg-zinc-950 text-zinc-500 uppercase text-[10px] tracking-wider border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      {columns.map((col: any, idx: number) => (
                        <th key={idx} className="p-3 font-bold">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-zinc-800 dark:text-zinc-200">
                    {[
                      { title: 'Grant Intake Application #2026-081', status: 'Submitted', module: 'Intake Records', assignee: 'Jane Smith', date: '2026-09-20' },
                      { title: 'Urgent Patient Case Escalation', status: 'In Review', module: 'Incident Triage', assignee: 'Alex Chen', date: '2026-09-19' },
                      { title: 'Quarterly Compliance Verification', status: 'Approved', module: 'Audit Hub', assignee: 'Registrar Team', date: '2026-09-18' }
                    ].map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                        <td className="p-3 font-bold text-zinc-900 dark:text-white">{row.title}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            row.status === 'Approved' ? 'bg-emerald-500/10 text-emerald-500' :
                            row.status === 'In Review' ? 'bg-amber-500/10 text-amber-500' :
                            'bg-cyan-500/10 text-cyan-500'
                          }`}>
                            {row.status}
                          </span>
                        </td>
                        <td className="p-3 font-medium text-zinc-600 dark:text-zinc-400">{row.module}</td>
                        <td className="p-3 font-medium text-zinc-600 dark:text-zinc-400">{row.assignee}</td>
                        <td className="p-3 font-mono text-[10px] text-zinc-400">{row.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Compiled SQL Query Block */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Code size={12} className="text-cyan-500" />
                  <span>Compiled PostgreSQL Query</span>
                </span>
                <span className="text-[9.5px] font-mono text-zinc-400">Parameterized Execution</span>
              </div>
              <div className="p-4 bg-zinc-950 rounded-2xl border border-zinc-800 font-mono text-[11px] text-cyan-400 overflow-x-auto leading-relaxed shadow-inner">
                {search.sql || 'SELECT r.id, r.module_id, m.name AS module_name, r.status, COALESCE(r.data->>\'title\', r.id) AS title, r.created_at FROM records r JOIN modules m ON m.id = r.module_id WHERE r.tenant_id = :tenantId AND r.status != \'archived\' ORDER BY r.created_at DESC;'}
              </div>
            </div>
          </div>
        );
      }

      case 'AGENT':
        /* AUTONOMOUS AGENT BLUEPRINT PREVIEW */
        const agentContent = art.content || {};
        const agentTools = Array.isArray(agentContent.tools) && agentContent.tools.length > 0
          ? agentContent.tools
          : [
              { id: 'tool_db_query', name: 'Platform Database Query', type: 'DATABASE_QUERY', description: 'Query and filter records across platform schemas', enabled: true },
              { id: 'tool_doc_parser', name: 'Document & OCR Parser', type: 'FILE_PARSER', description: 'Extract tables and entities from uploaded documents', enabled: true },
              { id: 'tool_workflow_dispatch', name: 'Workflow Dispatcher', type: 'WORKFLOW_TRIGGER', description: 'Trigger workflow executions and approval queues', enabled: true }
            ];

        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-violet-500/30 rounded-3xl p-6 shadow-2xl space-y-6 ${isFullscreen ? 'max-w-6xl mx-auto' : ''}`}>
            {/* Agent Header Banner */}
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-violet-500/20 to-indigo-500/20 text-violet-500 border border-violet-500/30 shadow-inner">
                  <Bot size={24} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>{art.name}</span>
                    </h3>
                    <span className="px-2.5 py-0.5 text-[10px] font-black uppercase rounded-full bg-violet-500/10 text-violet-500 border border-violet-500/20">
                      {agentContent.roleTitle || 'Autonomous Copilot'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 font-medium mt-0.5">
                    {art.description || 'Configured AI Digital Coworker with autonomous task execution & tool bindings'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenDedicatedBuilder}
                  className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs shadow-md shadow-violet-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Open in Agent Studio"
                >
                  <Bot size={14} />
                  <span>Open in Agent Studio</span>
                  <ArrowRight size={13} />
                </button>

                <button
                  onClick={() => {
                    const jsonStr = JSON.stringify(art.content, null, 2);
                    navigator.clipboard.writeText(jsonStr);
                    toast.success('Agent blueprint JSON copied to clipboard!');
                  }}
                  className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Copy Agent Config JSON"
                >
                  <Copy size={14} />
                </button>
              </div>
            </div>

            {/* Model & Persona Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-1">
                <div className="flex items-center gap-2 text-zinc-400 text-[10px] font-black uppercase tracking-wider">
                  <Cpu size={13} className="text-violet-500" />
                  <span>Model Engine</span>
                </div>
                <div className="text-sm font-black text-zinc-900 dark:text-white">
                  {agentContent.modelConfig?.model || 'gemini-2.5-flash'}
                </div>
                <div className="text-[10px] text-zinc-500 font-medium">
                  Temp: {agentContent.modelConfig?.temperature ?? 0.2} • Max Tokens: {agentContent.modelConfig?.maxOutputTokens || 2048}
                </div>
              </div>

              <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-1">
                <div className="flex items-center gap-2 text-zinc-400 text-[10px] font-black uppercase tracking-wider">
                  <Sparkles size={13} className="text-indigo-500" />
                  <span>Persona & Tone</span>
                </div>
                <div className="text-sm font-black text-zinc-900 dark:text-white truncate">
                  {agentContent.modelConfig?.systemPersona || 'Analytical & Precise'}
                </div>
                <div className="text-[10px] text-zinc-500 font-medium">
                  Enterprise-compliant conversational demeanor
                </div>
              </div>

              <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-1">
                <div className="flex items-center gap-2 text-zinc-400 text-[10px] font-black uppercase tracking-wider">
                  <Shield size={13} className="text-emerald-500" />
                  <span>Safety Guardrails</span>
                </div>
                <div className="text-sm font-black text-emerald-500">
                  {Math.round((agentContent.guardrails?.confidenceThreshold || 0.85) * 100)}% Confidence Gate
                </div>
                <div className="text-[10px] text-zinc-500 font-medium">
                  {agentContent.guardrails?.requireHumanApproval ? 'HITL Approval on Mutations' : 'Autonomous Auto-Dispatch'}
                </div>
              </div>
            </div>

            {/* System Directives & Instructions */}
            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <BookOpen size={13} className="text-violet-500" />
                <span>Core Behavioral Directives &amp; Instructions</span>
              </h4>
              <div className="p-5 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 font-mono text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
                {(agentContent.systemInstructions || 'You are an autonomous AI coworker deployed within Aurora.')
                  .split('\n')
                  .map((line: string, idx: number) => {
                    const trimmed = line.trim();
                    if (!trimmed) return <div key={idx} className="h-1" />;
                    return (
                      <p key={idx} className="font-medium text-[11px]">
                        {trimmed}
                      </p>
                    );
                  })}
              </div>
            </div>

            {/* Bound Tools & Skills Matrix */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Wrench size={13} className="text-violet-500" />
                  <span>Enabled Tools &amp; Capability Bindings ({agentTools.filter((t: any) => t.enabled !== false).length})</span>
                </h4>
                <span className="text-[10px] text-zinc-400 font-medium">Auto-authorized for workspace context</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {agentTools.map((tool: any, idx: number) => (
                  <div
                    key={tool.id || idx}
                    className={`p-3.5 rounded-2xl border transition-all flex items-start justify-between gap-2.5 ${
                      tool.enabled !== false
                        ? 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200/80 dark:border-zinc-800/80'
                        : 'bg-zinc-100/50 dark:bg-zinc-900/40 border-dashed border-zinc-200 dark:border-zinc-800 opacity-60'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="p-2 rounded-xl bg-violet-500/10 text-violet-500 border border-violet-500/20 shrink-0 mt-0.5">
                        <Wrench size={13} />
                      </div>
                      <div className="min-w-0">
                        <h5 className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                          {tool.name}
                        </h5>
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-0.5">
                          {tool.description}
                        </p>
                      </div>
                    </div>

                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase shrink-0 ${
                      tool.enabled !== false
                        ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400'
                    }`}>
                      {tool.enabled !== false ? 'ACTIVE' : 'OFF'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Workforce & Deployment Seat */}
            <div className="p-4 bg-gradient-to-r from-violet-500/10 via-indigo-500/5 to-teal-500/10 rounded-2xl border border-violet-500/20 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-violet-600 text-white font-bold shrink-0">
                  <Key size={16} />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-zinc-900 dark:text-white">
                    Workforce Placement: {agentContent.workforceMapping?.teamName || 'Operations Squad'}
                  </h5>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                    Seat Type: <span className="font-bold text-violet-500">{agentContent.workforceMapping?.licenceType || 'AI Agent Seat'}</span> • Role: {agentContent.workforceMapping?.role || 'Digital Coworker'}
                  </p>
                </div>
              </div>

              <span className="px-3 py-1 rounded-xl bg-white dark:bg-zinc-900 border border-violet-500/30 text-violet-600 dark:text-violet-400 text-xs font-black shadow-xs shrink-0">
                PROVISION ON DEPLOY
              </span>
            </div>
          </div>
        );

      case 'PAGE':
        /* SOLUTION ARCHITECTURE & VISION SPECIFICATION PREVIEW */
        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-indigo-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-5xl mx-auto' : ''}`}>
            {!isApproved && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-500/20 via-purple-500/15 to-emerald-500/20 border border-indigo-500/40 flex items-center justify-between gap-4 shadow-md">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-indigo-600 text-white font-bold shrink-0">
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-zinc-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                      <span>Stage 1: Solution Architecture Proposal</span>
                    </h4>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300 font-medium mt-0.5 leading-relaxed">
                      Review the proposal below. Once approved, Aurora will synthesize all downstream forms, workflows, data modules &amp; RBAC matrices.
                    </p>
                  </div>
                </div>

                {onApproveDesign && (
                  <button
                    onClick={onApproveDesign}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 text-white font-black text-xs shadow-lg shadow-emerald-500/20 transition-all flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 size={16} />
                    <span>Approve Solution Design</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                  <BookOpen size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-zinc-900 dark:text-white flex items-center gap-2">
                    <span>{art.name}</span>
                  </h3>
                  <p className="text-xs text-zinc-500 font-medium mt-0.5">
                    {art.description || 'Enterprise Solution Architecture Specification'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 text-[10px] font-black rounded-full uppercase tracking-wider border ${
                  isApproved
                    ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                }`}>
                  {isApproved ? 'APPROVED FOR PROVISIONING' : 'PROPOSAL PENDING APPROVAL'}
                </span>

                <button
                  onClick={() => setIsDrivePickerOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 hover:from-teal-500 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Save this Solution Design document to Aurora Drive"
                >
                  <HardDrive size={14} />
                  <span>Save to Drive</span>
                </button>

                <button
                  onClick={() => {
                    const content = art.content?.markdown || art.content?.text || JSON.stringify(art.content, null, 2);
                    navigator.clipboard.writeText(content);
                    toast.success('Architecture markdown copied to clipboard!');
                  }}
                  className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Copy Markdown Spec"
                >
                  <Copy size={14} />
                </button>
              </div>
            </div>

            <div className="p-6 bg-zinc-50 dark:bg-zinc-950 rounded-3xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-4 shadow-inner">
              {((art.content?.markdown || art.content?.text || '') as string)
                .split('\n')
                .map((line: string, idx: number) => {
                  const trimmed = line.trim();
                  if (!trimmed) return <div key={idx} className="h-1" />;

                  if (trimmed.startsWith('# ')) {
                    return (
                      <h1 key={idx} className="text-base font-black text-indigo-600 dark:text-indigo-400 border-b border-indigo-500/20 pb-2 mb-3 tracking-tight flex items-center gap-2">
                        <BookOpen size={18} className="text-indigo-500" />
                        <span>{trimmed.replace('# ', '')}</span>
                      </h1>
                    );
                  }

                  if (trimmed.startsWith('## ')) {
                    return (
                      <div key={idx} className="mt-5 mb-2.5 flex items-center gap-2 font-black text-xs uppercase tracking-wider text-zinc-900 dark:text-white bg-indigo-500/10 border-l-4 border-indigo-500 px-3 py-1.5 rounded-r-xl">
                        <FileText size={13} className="text-indigo-500 shrink-0" />
                        <span>{trimmed.replace('## ', '')}</span>
                      </div>
                    );
                  }

                  if (trimmed.startsWith('> ')) {
                    return (
                      <blockquote key={idx} className="p-3 my-2 bg-gradient-to-r from-indigo-500/10 via-purple-500/5 to-teal-500/10 border-l-4 border-teal-500 rounded-r-2xl text-xs font-medium text-zinc-700 dark:text-zinc-200 italic shadow-xs">
                        {trimmed.replace('> ', '').replace(/\*\*(.*?)\*\*/g, '$1')}
                      </blockquote>
                    );
                  }

                  if (trimmed === '---') {
                    return <hr key={idx} className="border-zinc-200 dark:border-zinc-800 my-4" />;
                  }

                  const parts = trimmed.split('**');
                  return (
                    <p key={idx} className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed font-medium">
                      {parts.map((part, pIdx) => (
                        pIdx % 2 === 1 ? (
                          <strong key={pIdx} className="font-bold text-zinc-900 dark:text-white">{part}</strong>
                        ) : (
                          <span key={pIdx}>{part}</span>
                        )
                      ))}
                    </p>
                  );
                })}
            </div>
          </div>
        );

      case 'MODULE':
        /* DATA MODULE SCHEMA PREVIEW */
        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-blue-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-6xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-blue-500/10 text-blue-500 border border-blue-500/20">
                  <Layers size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{art.name}</h3>
                  <p className="text-xs text-zinc-500">Relational Database Table & Schema Definition</p>
                </div>
              </div>
              <span className="px-2.5 py-1 text-[10px] font-bold rounded-full bg-blue-500/10 text-blue-500 uppercase">MODULE SCHEMA</span>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left text-xs font-sans">
                <thead className="bg-zinc-100 dark:bg-zinc-950 text-zinc-500 uppercase text-[10px] tracking-wider border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="p-3 font-bold">Field Key</th>
                    <th className="p-3 font-bold">Display Label</th>
                    <th className="p-3 font-bold">Type</th>
                    <th className="p-3 font-bold">Validation</th>
                    <th className="p-3 font-bold">Sample Record Mockup</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-zinc-800 dark:text-zinc-200">
                  {(art.content?.fields || [
                    { id: 'f_id', label: 'Record ID', type: 'UUID', required: true, sample: 'rec_940218' },
                    { id: 'f_subject', label: 'Subject Title', type: 'VARCHAR(255)', required: true, sample: 'Tier-2 Escalation Alert' },
                    { id: 'f_category', label: 'Classification Tier', type: 'ENUM', required: true, sample: 'Tier 1 Standard' },
                    { id: 'f_owner', label: 'Owner Stakeholder Email', type: 'EMAIL', required: true, sample: 'alex@aurora.io' },
                    { id: 'f_created', label: 'Created Timestamp', type: 'DATETIME', required: false, sample: '2026-08-15 10:04' }
                  ]).map((field: any, i: number) => (
                    <tr key={i} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="p-3 font-mono text-[11px] text-indigo-500 font-bold">{field.id}</td>
                      <td className="p-3 font-semibold">{field.label}</td>
                      <td className="p-3 font-mono text-[10px] text-purple-400">{field.type}</td>
                      <td className="p-3 text-[10px]">
                        {field.required ? (
                          <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 font-bold">Required</span>
                        ) : (
                          <span className="text-zinc-400">Optional</span>
                        )}
                      </td>
                      <td className="p-3 font-mono text-[11px] text-emerald-400">{field.sample || 'Sample Data'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'REPORT':
        /* REPORTS & ANALYTICS DASHBOARD PREVIEW */
        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-indigo-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-6xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                  <BarChart2 size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{art.name}</h3>
                  <p className="text-xs text-zinc-500">Analytics Dashboard & KPI Summary Cards Canvas</p>
                </div>
              </div>
              <span className="px-2.5 py-1 text-[10px] font-bold rounded-full bg-indigo-500/10 text-indigo-500 uppercase">REPORTS & ANALYTICS</span>
            </div>

            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                <span className="text-[10px] font-bold text-zinc-400 uppercase">Total Submissions</span>
                <div className="text-2xl font-black text-zinc-900 dark:text-white mt-1">1,248</div>
                <span className="text-[10px] text-emerald-500 font-bold">↑ 18.4% vs last month</span>
              </div>
              <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                <span className="text-[10px] font-bold text-zinc-400 uppercase">Avg SLA Resolution Time</span>
                <div className="text-2xl font-black text-indigo-500 mt-1">1.8 Hours</div>
                <span className="text-[10px] text-indigo-400 font-bold">Target: &lt; 4.0 Hours</span>
              </div>
              <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                <span className="text-[10px] font-bold text-zinc-400 uppercase">SLA Compliance Rate</span>
                <div className="text-2xl font-black text-emerald-500 mt-1">98.2%</div>
                <span className="text-[10px] text-emerald-500 font-bold">Passed Audit Checks</span>
              </div>
            </div>

            {/* Interactive Bar Chart Simulation */}
            <div className="p-5 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-zinc-800 dark:text-zinc-200">
                <span>Monthly Case Volume Breakdown</span>
                <span className="text-[10px] text-zinc-400 font-mono">2026 Q3 Data</span>
              </div>
              <div className="h-32 flex items-end justify-between gap-3 pt-4 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                {[
                  { label: 'Jan', height: '60%', count: 420 },
                  { label: 'Feb', height: '80%', count: 680 },
                  { label: 'Mar', height: '45%', count: 310 },
                  { label: 'Apr', height: '95%', count: 890 },
                  { label: 'May', height: '70%', count: 540 },
                  { label: 'Jun', height: '85%', count: 720 }
                ].map((bar, idx) => (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1 group">
                    <div className="w-full bg-indigo-500/20 group-hover:bg-indigo-500/40 rounded-t-lg transition-all relative overflow-hidden" style={{ height: bar.height }}>
                      <div className="absolute inset-0 bg-gradient-to-t from-indigo-600 to-teal-400 opacity-80" />
                    </div>
                    <span className="text-[10px] font-bold text-zinc-400">{bar.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'AUTOMATION': {
        /* REAL AUTOMATION RULES PIPELINE PREVIEW */
        const autContent = art.content || {};
        const primaryAut = Array.isArray(autContent.automations) && autContent.automations.length > 0
          ? autContent.automations[0]
          : autContent;
        const triggers: any[] = Array.isArray(primaryAut.triggers) ? primaryAut.triggers : [];
        const actionsList: any[] = Array.isArray(primaryAut.actions) ? primaryAut.actions : [];
        const conditionExpr = primaryAut.conditions || '';
        const visualConds: any[] = Array.isArray(primaryAut.inputs?.visualConditions) ? primaryAut.inputs.visualConditions : [];
        const guardRulesetId = primaryAut.inputs?.validationRulesetId || '';
        const isActiveAut = primaryAut.isActive !== false;
        const firstTrigger = triggers[0];
        const triggerLabel = firstTrigger
          ? (firstTrigger.type === 'MODULE_EVENT' ? firstTrigger.on : firstTrigger.type) || 'EVENT'
          : 'No trigger configured';

        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-amber-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-5xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                  <Zap size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{art.name}</h3>
                  <p className="text-xs text-zinc-500">{art.description || primaryAut.description || 'Event-driven background automation pipeline'}</p>
                </div>
              </div>
              <span className={`px-2.5 py-1 text-[10px] font-bold rounded-full uppercase ${isActiveAut ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'}`}>
                {isActiveAut ? 'ACTIVE AUTOMATION' : 'PAUSED'}
              </span>
            </div>

            <div className="space-y-3">
              <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-500 font-bold flex items-center justify-center text-xs">⚡</div>
                  <div>
                    <span className="text-xs font-bold text-zinc-900 dark:text-white">Trigger Event</span>
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono block">
                      {triggerLabel}
                      {firstTrigger?.cronExpression ? ` (${firstTrigger.cronExpression})` : ''}
                      {firstTrigger?.toStatus ? ` → ${firstTrigger.toStatus}` : ''}
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  {triggers.length || 0} trigger{triggers.length === 1 ? '' : 's'}
                </span>
              </div>

              {(conditionExpr || visualConds.length > 0 || guardRulesetId) && (
                <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between ml-4 border-l-4 border-l-indigo-500">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-500 font-bold flex items-center justify-center text-xs">IF</div>
                    <div>
                      <span className="text-xs font-bold text-zinc-900 dark:text-white">Precondition Gate</span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono block">
                        {conditionExpr
                          ? conditionExpr
                          : visualConds.length > 0
                          ? visualConds.map((c: any) => `${c.fieldId} ${c.operator} ${c.value ?? ''}`).join(` ${primaryAut.inputs?.conditionMatchType || 'AND'} `)
                          : ''}
                        {guardRulesetId ? `${conditionExpr || visualConds.length ? ' · ' : ''}Rules Studio Guard: ${guardRulesetId}` : ''}
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/10 text-indigo-500">Guard</span>
                </div>
              )}

              <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 ml-8 border-l-4 border-l-emerald-500 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-500 font-bold flex items-center justify-center text-xs">➜</div>
                    <div>
                      <span className="text-xs font-bold text-zinc-900 dark:text-white">Action Steps</span>
                      <span className="text-[10px] text-zinc-500 block">
                        {actionsList.length === 0
                          ? 'No actions configured yet'
                          : `${actionsList.length} sequential step${actionsList.length === 1 ? '' : 's'}`}
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-500">Pipeline</span>
                </div>
                {actionsList.length > 0 && (
                  <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 space-y-1.5">
                    {actionsList.map((act: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                          {idx + 1}. {act.name || act.type}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">{act.type}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      }

      case 'INTEGRATION':
      case 'API':
        /* INTEGRATION & API CONNECTOR PREVIEW */
        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-rose-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-5xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
                  <Plug size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{art.name}</h3>
                  <p className="text-xs text-zinc-500">Third-Party Integration Connector & API Mapping Matrix</p>
                </div>
              </div>
              <span className="px-2.5 py-1 text-[10px] font-bold rounded-full bg-rose-500/10 text-rose-500 uppercase">POST /api/v1/intake</span>
            </div>

            <div className="space-y-3">
              <div className="p-4 bg-zinc-950 rounded-2xl border border-zinc-800 font-mono text-xs text-emerald-400 overflow-x-auto leading-relaxed">
                <span className="text-zinc-500">// OpenAPI Integration Specification Payload</span><br />
                {JSON.stringify(art.content?.payload || {
                  endpoint: 'https://api.aurora.io/v1/solutions/intake',
                  method: 'POST',
                  authentication: 'Bearer OAuth2_Token',
                  headers: { 'Content-Type': 'application/json', 'x-tenant-id': 'tenant_enterprise_01' },
                  dataSchemaMapping: {
                    subject: '{{form.f_title}}',
                    classification: '{{form.f_category}}',
                    ownerEmail: '{{form.f_owner}}'
                  }
                }, null, 2)}
              </div>
            </div>
          </div>
        );

      case 'VALIDATION':
        /* VALIDATION RULES PREVIEW */
        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-sky-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-5xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-sky-500/10 text-sky-500 border border-sky-500/20">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{art.name}</h3>
                  <p className="text-xs text-zinc-500">Field & Business Data Quality Validation Ruleset</p>
                </div>
              </div>
              <span className="px-2.5 py-1 text-[10px] font-bold rounded-full bg-sky-500/10 text-sky-500 uppercase">VALIDATION RULEBOOK</span>
            </div>

            <div className="space-y-3">
              <div className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-zinc-900 dark:text-white">
                  <span>Rule: Stakeholder Email Validation</span>
                  <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 text-[10px]">BLOCKING ERROR</span>
                </div>
                <div className="p-2.5 bg-zinc-900 rounded-xl font-mono text-[11px] text-indigo-400">
                  {"REGEX_MATCH(f_owner, '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$')"}
                </div>
                <p className="text-xs text-rose-500 font-medium italic">
                  &quot;Please provide a valid stakeholder email address to submit intake.&quot;
                </p>
              </div>
            </div>
          </div>
        );

      case 'METRIC':
      case 'KPI' as any:
        /* SEMANTIC METRIC & KPI STUDIO PREVIEW */
        const metricData = art.content || {};
        const targetVal = metricData.targetValue ?? 95;
        const formatType = metricData.format || 'percentage';
        const suffixStr = metricData.formatOptions?.suffix || (formatType === 'percentage' ? '%' : '');
        const prefixStr = metricData.formatOptions?.prefix || (formatType === 'currency' ? '$' : '');
        const thresholdsList = Array.isArray(metricData.thresholds) && metricData.thresholds.length > 0
          ? metricData.thresholds
          : [
              { id: '1', condition: 'gte', value: 90, color: 'emerald', label: 'Optimal' },
              { id: '2', condition: 'lt', value: 75, color: 'rose', label: 'Critical' }
            ];

        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-emerald-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-5xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-500 border border-emerald-500/30 shadow-inner">
                  <Target size={24} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>{art.name}</span>
                    </h3>
                    <span className="px-2.5 py-0.5 text-[10px] font-black uppercase rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                      {metricData.category || 'Operations Metric'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 font-medium mt-0.5">
                    {art.description || 'Calculated business metric definition with threshold alerts and time horizon slices'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenDedicatedBuilder}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Open in Metrics Studio"
                >
                  <Target size={14} />
                  <span>Open in Metrics Studio</span>
                  <ArrowRight size={13} />
                </button>

                <button
                  onClick={() => {
                    const jsonStr = JSON.stringify(art.content, null, 2);
                    navigator.clipboard.writeText(jsonStr);
                    toast.success('Metric KPI definition JSON copied to clipboard!');
                  }}
                  className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Copy Metric JSON"
                >
                  <Copy size={14} />
                </button>
              </div>
            </div>

            {/* KPI Performance Card Banner */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Target Benchmark</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 text-[10px] font-bold">
                    {metricData.trendDirection === 'lower_is_better' ? 'Lower is Better' : 'Higher is Better'}
                  </span>
                </div>
                <div className="text-2xl font-black text-zinc-900 dark:text-white flex items-baseline gap-1">
                  <span>{prefixStr}{targetVal}{suffixStr}</span>
                  <span className="text-xs text-zinc-400 font-medium">Goal</span>
                </div>
                <p className="text-[11px] text-zinc-500 font-medium">
                  Horizon: <span className="font-bold text-zinc-700 dark:text-zinc-300">{metricData.timeHorizon || 'trailing_30d'}</span>
                </p>
              </div>

              <div className="p-5 bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-cyan-500/10 rounded-2xl border border-emerald-500/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Simulated Health</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500 text-white text-[10px] font-black">
                    Optimal
                  </span>
                </div>
                <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <TrendingUp size={22} className="text-emerald-500" />
                  <span>{prefixStr}{typeof targetVal === 'number' ? Math.round(targetVal * 1.02 * 10) / 10 : 96.4}{suffixStr}</span>
                </div>
                <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 font-medium">
                  +3.2% vs previous reporting period
                </p>
              </div>

              <div className="p-5 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Calculation Engine</span>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-500 font-mono text-[10px] font-bold">
                    {metricData.sourceConfig?.aggregateType?.toUpperCase() || 'PERCENTAGE'}
                  </span>
                </div>
                <div className="text-xs font-mono font-bold text-indigo-500 truncate mt-1">
                  {metricData.sourceConfig?.aggregateField ? `FIELD: ${metricData.sourceConfig.aggregateField}` : 'AGGREGATE: All Records'}
                </div>
                <p className="text-[11px] text-zinc-500 font-medium">
                  Source: <span className="font-bold text-zinc-700 dark:text-zinc-300">{metricData.sourceType || 'module_record'}</span>
                </p>
              </div>
            </div>

            {/* Threshold Rules Matrix */}
            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Zap size={13} className="text-amber-500" />
                <span>Threshold Evaluation &amp; Automation Triggers</span>
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {thresholdsList.map((rule: any, rIdx: number) => (
                  <div key={rIdx} className="p-3.5 bg-zinc-50 dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-3 h-3 rounded-full ${
                        rule.color === 'rose' ? 'bg-rose-500' :
                        rule.color === 'amber' ? 'bg-amber-500' :
                        rule.color === 'blue' ? 'bg-blue-500' : 'bg-emerald-500'
                      }`} />
                      <div>
                        <span className="text-xs font-bold text-zinc-900 dark:text-white">{rule.label}</span>
                        <span className="text-[10px] text-zinc-400 font-mono block">Condition: {rule.condition.toUpperCase()} {rule.value}{suffixStr}</span>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      rule.color === 'rose' ? 'bg-rose-500/10 text-rose-500' :
                      rule.color === 'amber' ? 'bg-amber-500/10 text-amber-500' :
                      'bg-emerald-500/10 text-emerald-500'
                    }`}>
                      {rule.color === 'rose' ? 'Trigger SLA Alert' : 'Healthy Status'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'CONTENT':
      case 'TEMPLATE':
        /* CONTENT & DOCUMENT BUILDER PREVIEW */
        const contentInfo = art.content || {};
        const contentBlocks = Array.isArray(contentInfo.blocks) ? contentInfo.blocks : [];
        const metadata = contentInfo.metadata || {};

        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-purple-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-5xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-purple-500/20 to-pink-500/20 text-purple-500 border border-purple-500/30 shadow-inner">
                  <FileText size={24} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>{art.name}</span>
                    </h3>
                    <span className="px-2.5 py-0.5 text-[10px] font-black uppercase rounded-full bg-purple-500/10 text-purple-500 border border-purple-500/20">
                      {contentInfo.type || 'Letter Template'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 font-medium mt-0.5">
                    {art.description || 'Dynamic block-based transactional document/email template with schema merge tokens'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenDedicatedBuilder}
                  className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md shadow-purple-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Open in Content Studio"
                >
                  <FileText size={14} />
                  <span>Open in Content Studio</span>
                  <ArrowRight size={13} />
                </button>

                <button
                  onClick={() => {
                    const templateContent = contentInfo.content || JSON.stringify(contentBlocks, null, 2);
                    navigator.clipboard.writeText(templateContent);
                    toast.success('Document template content copied to clipboard!');
                  }}
                  className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Copy Document Template HTML/JSON"
                >
                  <Copy size={14} />
                </button>
              </div>
            </div>

            {/* Template Format & Channel Pill */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-xl font-bold border border-zinc-200 dark:border-zinc-700 flex items-center gap-1.5">
                <Mail size={13} className="text-purple-500" />
                <span>Modal: {contentInfo.type?.toUpperCase() || 'LETTER'}</span>
              </span>
              {metadata.subject && (
                <span className="px-3 py-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-xl font-bold border border-purple-500/20">
                  Subject: {metadata.subject}
                </span>
              )}
              {metadata.paperSize && (
                <span className="px-3 py-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 rounded-xl font-medium border border-zinc-200 dark:border-zinc-700">
                  Paper: {metadata.paperSize} ({metadata.orientation || 'portrait'})
                </span>
              )}
              <span className="px-3 py-1 bg-emerald-500/10 text-emerald-500 rounded-xl font-bold">
                {contentBlocks.length > 0 ? `${contentBlocks.length} Canvas Blocks` : 'HTML Template'}
              </span>
            </div>

            {/* Block Canvas Render Viewport */}
            <div className="p-6 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4 shadow-inner">
              {contentBlocks.length > 0 ? (
                contentBlocks.map((blk: any, bIdx: number) => {
                  if (blk.type === 'letterhead') {
                    return (
                      <div key={bIdx} className="p-4 bg-gradient-to-r from-purple-600 to-indigo-700 rounded-xl text-white flex items-center justify-between shadow-md">
                        <div>
                          <h4 className="text-sm font-black tracking-wide">{blk.data?.organizationName || 'Aurora Enterprise Platform'}</h4>
                          <p className="text-[11px] opacity-80">{blk.data?.department || 'Official Administration Hub'}</p>
                        </div>
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-white/20">OFFICIAL NOTICE</span>
                      </div>
                    );
                  }

                  if (blk.type === 'heading') {
                    return (
                      <h3 key={bIdx} className="text-base font-black text-zinc-900 dark:text-white border-b border-zinc-200 dark:border-zinc-800 pb-2 pt-1">
                        {blk.data?.text || 'Notice Title'}
                      </h3>
                    );
                  }

                  if (blk.type === 'text') {
                    const textRaw = blk.data?.content || blk.data?.text || '';
                    return (
                      <p key={bIdx} className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed font-medium">
                        {textRaw.split(/(\{\{[^}]+\}\})/).map((part: string, pIdx: number) => {
                          if (part.startsWith('{{') && part.endsWith('}}')) {
                            return (
                              <span key={pIdx} className="px-1.5 py-0.5 mx-0.5 bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-mono font-bold rounded text-[11px] border border-indigo-500/20">
                                {part}
                              </span>
                            );
                          }
                          return <span key={pIdx}>{part}</span>;
                        })}
                      </p>
                    );
                  }

                  if (blk.type === 'callout') {
                    return (
                      <div key={bIdx} className="p-4 bg-purple-500/10 border-l-4 border-purple-500 rounded-r-xl space-y-1">
                        <span className="text-xs font-bold text-purple-600 dark:text-purple-400">{blk.data?.title || 'Important Notice'}</span>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300">{blk.data?.content || ''}</p>
                      </div>
                    );
                  }

                  if (blk.type === 'signature_block') {
                    return (
                      <div key={bIdx} className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-mono text-zinc-400">_____________________________</p>
                          <p className="font-bold text-zinc-900 dark:text-white mt-1">{blk.data?.signerName || 'Authorized Signatory'}</p>
                          <p className="text-[11px] text-zinc-500">{blk.data?.signerTitle || 'Lead Officer'}</p>
                        </div>
                        <span className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-500 font-bold text-[10px]">
                          DIGITALLY VERIFIED
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div key={bIdx} className="p-3 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-500">
                      Block: {blk.type}
                    </div>
                  );
                })
              ) : (
                <div className="text-xs leading-relaxed space-y-3 font-sans">
                  <p className="font-bold text-zinc-900 dark:text-white text-sm">Subject: {metadata.subject || `Notice - {{f_title}}`}</p>
                  <hr className="border-zinc-200 dark:border-zinc-800" />
                  <p className="text-zinc-700 dark:text-zinc-300">
                    Hello <span className="px-1.5 py-0.5 bg-indigo-500/10 text-indigo-500 font-mono font-bold rounded">&#123;&#123;f_name&#125;&#125;</span>,<br /><br />
                    Your record submission <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500 font-mono font-bold rounded">&#123;&#123;f_ref&#125;&#125;</span> has been successfully processed under status <span className="px-1.5 py-0.5 bg-purple-500/10 text-purple-500 font-mono font-bold rounded">&#123;&#123;f_status&#125;&#125;</span>.
                  </p>
                </div>
              )}
            </div>
          </div>
        );

      case 'NAVIGATION':
        /* NAVIGATION TREE PREVIEW */
        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-teal-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-5xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-teal-500/10 text-teal-500 border border-teal-500/20">
                  <Globe size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{art.name}</h3>
                  <p className="text-xs text-zinc-500">Portal Navigation Tree & Sidebar Route Architect</p>
                </div>
              </div>
              <span className="px-2.5 py-1 text-[10px] font-bold rounded-full bg-teal-500/10 text-teal-500 uppercase">NAVIGATION TREE</span>
            </div>

            <div className="space-y-2">
              {(art.content?.items || [
                { label: 'Dashboard & Overview', path: '/workspace/dashboard' },
                { label: 'Client Intake Portal', path: '/workspace/intake' },
                { label: 'Service Escalation Triage', path: '/workspace/triage' },
                { label: 'Reports & Analytics', path: '/workspace/reports' }
              ]).map((navItem: any, idx: number) => (
                <div key={idx} className="p-3 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/60 dark:border-zinc-800 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-teal-500/10 text-teal-500 flex items-center justify-center font-bold text-xs">
                      {idx + 1}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-zinc-900 dark:text-white">{navItem.label}</span>
                      <span className="text-[10px] text-zinc-400 font-mono block">{navItem.path}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'GLOBAL_LIST':
        /* GLOBAL LIST PICKLIST PREVIEW */
        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-amber-500/30 rounded-3xl p-6 shadow-2xl space-y-5 ${isFullscreen ? 'max-w-5xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                  <CheckCircle2 size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{art.name}</h3>
                  <p className="text-xs text-zinc-500">Shared Dropdown Picklist & Enum Registry</p>
                </div>
              </div>
              <span className="px-2.5 py-1 text-[10px] font-bold rounded-full bg-amber-500/10 text-amber-500 uppercase">GLOBAL LIST</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(art.content?.options || [
                'Tier 1 Standard',
                'Tier 2 Escalated',
                'Tier 3 Executive',
                'VIP Concierge'
              ]).map((opt: string, idx: number) => (
                <div key={idx} className="p-3 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200/60 dark:border-zinc-800 flex items-center justify-between text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <span>{opt}</span>
                  <Check size={14} className="text-amber-500" />
                </div>
              ))}
            </div>
          </div>
        );

      case 'PERMISSION':
        /* ROLES & PERMISSIONS MATRIX PREVIEW */
        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-rose-500/30 rounded-3xl p-6 shadow-2xl space-y-6 ${isFullscreen ? 'max-w-6xl mx-auto' : ''}`}>
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">{art.name}</h3>
                  <p className="text-xs text-zinc-500">Role-Based Access Control (RBAC) & Data Access Scope Matrix</p>
                </div>
              </div>
              <span className="px-3 py-1 text-[10px] font-black tracking-wider rounded-full bg-rose-500/10 text-rose-500 uppercase border border-rose-500/20">
                SECURITY & PERMISSIONS
              </span>
            </div>

            {/* Proposed User Roles Summary Grid */}
            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400">Proposed Workspace Roles</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {(art.content?.roles || [
                  { name: 'Workspace Admin', level: 'Full Control', description: 'Unrestricted administrative access to all records & configuration.' },
                  { name: 'Department Manager', level: 'Scoped Management', description: 'Can create, edit, & export records within assigned department.' },
                  { name: 'Standard Agent', level: 'Operational Access', description: 'Can view & update assigned cases, submit intake requests.' },
                  { name: 'Client Portal User', level: 'Restricted Self-Service', description: 'Read-only access to own profile & submitted tickets.' }
                ]).map((r: any, idx: number) => (
                  <div key={idx} className="p-3.5 bg-zinc-50 dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-zinc-900 dark:text-white">{r.name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border border-indigo-500/20">
                        {r.level}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">{r.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Capability Matrix Table */}
            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400">Resource Permission Matrix</h4>
              <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-zinc-100 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 text-[10px] font-black uppercase tracking-wider">
                    <tr>
                      <th className="p-3">Resource / Module</th>
                      <th className="p-3 text-center">Read</th>
                      <th className="p-3 text-center">Create</th>
                      <th className="p-3 text-center">Edit</th>
                      <th className="p-3 text-center">Delete</th>
                      <th className="p-3 text-center">Export</th>
                      <th className="p-3">Data Access Scope</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 font-medium">
                    {(art.content?.matrix || [
                      { resource: 'Intake Forms & Records', read: true, create: true, edit: true, delete: true, export: true, scope: 'Workspace-wide' },
                      { resource: 'SLA Escalation Workflows', read: true, create: false, edit: true, delete: false, export: true, scope: 'Department' },
                      { resource: 'Customer PII Data', read: true, create: true, edit: true, delete: false, export: false, scope: 'Record Owner' },
                      { resource: 'Analytics Dashboards', read: true, create: false, edit: false, delete: false, export: true, scope: 'Workspace-wide' }
                    ]).map((row: any, idx: number) => (
                      <tr key={idx} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors">
                        <td className="p-3 font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-rose-500" />
                          <span>{row.resource}</span>
                        </td>
                        <td className="p-3 text-center">{row.read ? <span className="text-emerald-500 font-bold">✓</span> : <span className="text-zinc-600">✕</span>}</td>
                        <td className="p-3 text-center">{row.create ? <span className="text-emerald-500 font-bold">✓</span> : <span className="text-zinc-600">✕</span>}</td>
                        <td className="p-3 text-center">{row.edit ? <span className="text-emerald-500 font-bold">✓</span> : <span className="text-zinc-600">✕</span>}</td>
                        <td className="p-3 text-center">{row.delete ? <span className="text-emerald-500 font-bold">✓</span> : <span className="text-zinc-600">✕</span>}</td>
                        <td className="p-3 text-center">{row.export ? <span className="text-emerald-500 font-bold">✓</span> : <span className="text-zinc-600">✕</span>}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            {row.scope}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );

      case 'WORKFLOW':
        /* VISUAL WORKFLOW GRAPH & FLOWCHART PREVIEW */
        const flowNodes = Array.isArray(art.content?.nodes) && art.content.nodes.length > 0
          ? art.content.nodes
          : [
              { id: 'node_1', label: 'Public Registration Form Submitted', type: 'TRIGGER', status: 'completed', description: 'Triggered when a registration application is submitted' },
              { id: 'node_2', label: 'Verify Identity & Supporting Docs', type: 'ACTION', status: 'active', description: 'Agent verifies hospital discharge & parent ID documents' },
              { id: 'node_3', label: 'Evaluate SA Health Rules & SLA (4H)', type: 'AUTOMATION', status: 'pending', description: 'System checks processing SLA timers & escalates if overdue' },
              { id: 'node_4', label: 'Approve & Issue Birth Certificate', type: 'APPROVAL', status: 'pending', description: 'Final registrar approval & digital certificate dispatch' }
            ];

        return (
          <div className={`bg-white/90 dark:bg-zinc-900/90 border border-emerald-500/30 rounded-3xl p-6 shadow-2xl space-y-6 ${isFullscreen ? 'max-w-6xl mx-auto' : ''}`}>
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                  <GitBranch size={22} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                    <span>{art.name}</span>
                  </h3>
                  <p className="text-xs text-zinc-500 font-medium">
                    Visual Workflow Process Graph & Execution Flowchart Diagram
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 text-[10px] font-black rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 uppercase tracking-wider">
                ACTIVE WORKFLOW GRAPH
              </span>
            </div>

            {/* Flowchart Node Canvas */}
            <div className="p-6 bg-zinc-50 dark:bg-zinc-950 rounded-3xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-3 relative">
              <div className="flex flex-col space-y-3">
                {flowNodes.map((node: any, idx: number) => {
                  const isLast = idx === flowNodes.length - 1;
                  const nodeType = node.type || (idx === 0 ? 'TRIGGER' : isLast ? 'APPROVAL' : 'ACTION');
                  
                  let badgeColor = 'bg-emerald-500/20 text-emerald-500 border-emerald-500/30';
                  let iconText = '⚡';
                  if (nodeType === 'TRIGGER') {
                    badgeColor = 'bg-amber-500/20 text-amber-500 border-amber-500/30';
                    iconText = '⚡';
                  } else if (nodeType === 'ACTION') {
                    badgeColor = 'bg-indigo-500/20 text-indigo-500 border-indigo-500/30';
                    iconText = '⚙️';
                  } else if (nodeType === 'AUTOMATION') {
                    badgeColor = 'bg-purple-500/20 text-purple-500 border-purple-500/30';
                    iconText = '🤖';
                  } else if (nodeType === 'APPROVAL') {
                    badgeColor = 'bg-emerald-500/20 text-emerald-500 border-emerald-500/30';
                    iconText = '✅';
                  }

                  return (
                    <React.Fragment key={node.id || idx}>
                      <div className="group relative p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/40 rounded-2xl shadow-sm transition-all flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold border ${badgeColor}`}>
                            {iconText}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono font-bold text-zinc-400">Step {idx + 1}</span>
                              <span className={`px-2 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase border ${badgeColor}`}>
                                {nodeType}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-zinc-900 dark:text-white mt-0.5">
                              {node.label}
                            </h4>
                            {node.description && (
                              <p className="text-[11px] text-zinc-500 mt-0.5 leading-relaxed">
                                {node.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            node.status === 'completed'
                              ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                              : node.status === 'active'
                              ? 'bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 animate-pulse'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 border border-zinc-200 dark:border-zinc-700'
                          }`}>
                            {node.status || 'Active'}
                          </span>
                        </div>
                      </div>

                      {!isLast && (
                        <div className="flex justify-center my-0.5">
                          <div className="w-7 h-7 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-400 shadow-xs">
                            <ArrowRight size={13} className="rotate-90 text-emerald-500" />
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </div>
        );

      case 'FORM':
      default:
        /* DYNAMIC FORM PREVIEW */
        return (
          <div className={`bg-gradient-to-br from-teal-500/10 via-indigo-500/10 to-purple-500/10 dark:from-teal-500/5 dark:via-indigo-500/5 dark:to-purple-500/5 border border-zinc-200/80 dark:border-zinc-800/80 rounded-3xl p-6 shadow-xl relative overflow-hidden ${isFullscreen ? 'max-w-5xl mx-auto' : ''}`}>
            <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 max-w-md mx-auto shadow-2xl space-y-5">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-black text-zinc-900 dark:text-white tracking-tight">
                  {art?.content?.title || art?.name || 'Client Intake Form'}
                </h2>
                <p className="text-xs text-zinc-500 font-medium">
                  {art?.content?.subtitle || 'Full screen, well-designed built-in components built.'}
                </p>
              </div>

              <div className="space-y-4 pt-2">
                {Array.isArray(art?.content?.fields) && art.content.fields.length > 0 ? (
                  <div className="grid grid-cols-12 gap-3">
                    {art.content.fields.map((field: any) => {
                      const colSpan = field.colSpan || 12;
                      const spanClass = colSpan === 6 ? 'col-span-6' : 'col-span-12';

                      return (
                        <div key={field.id} className={spanClass}>
                          <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                            {field.label} {field.required && <span className="text-rose-500">*</span>}
                          </label>

                          {field.type === 'select' ? (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => setIsTierOpen(!isTierOpen)}
                                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-emerald-500/50 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white font-medium flex items-center justify-between outline-none focus:ring-2 focus:ring-emerald-500/40"
                              >
                                <span>{tierDropdownValue || field.options?.[0] || 'Select Option'}</span>
                                <ChevronDown size={14} className="text-zinc-400" />
                              </button>

                              {isTierOpen && field.options && (
                                <div className="absolute top-full left-0 w-full mt-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl z-30 p-1 space-y-0.5">
                                  {field.options.map((opt: string) => (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() => {
                                        setTierDropdownValue(opt);
                                        setIsTierOpen(false);
                                      }}
                                      className="w-full text-left px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg"
                                    >
                                      {opt}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : (
                            <input
                              type={field.type || 'text'}
                              placeholder={field.placeholder || ''}
                              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 mb-1">First Name *</label>
                        <input type="text" placeholder="First name" className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white font-medium outline-none" />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 mb-1">Last Name *</label>
                        <input type="text" placeholder="Last name" className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white font-medium outline-none" />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toast.success('Test form submission successful!')}
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md cursor-pointer"
                    >
                      Submit Test Data
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-xl shadow-black/5 dark:shadow-none p-5 relative">
      {viewMode === 'grid' ? (
        /* NotebookLM Studio Tile Grid View */
        <div className="flex-1 flex flex-col min-h-0 space-y-4">
          {/* Top Studio Grid Header */}
          <div className="flex items-center justify-between pb-3 border-b border-zinc-200/60 dark:border-white/5 shrink-0">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                <span>Solution</span>
                <span className="text-[10px] text-indigo-500 font-bold">({artifacts.length} Artifacts)</span>
              </h3>
            </div>


            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                title="Collapse Studio Pane"
              >
                <PanelRightClose size={16} />
              </button>
            )}
          </div>

          {/* NotebookLM Interactive Artifact Tiles Grid (3x3 Grid) */}
          <div className="flex-1 overflow-y-auto space-y-4 custom-scrollbar pr-1">
            {artifacts.length === 0 ? (
              <div className="p-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl text-center space-y-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 flex items-center justify-center mx-auto">
                  <Sparkles size={20} />
                </div>
                <h4 className="text-xs font-bold text-zinc-900 dark:text-white">No Solution Artifacts Generated Yet</h4>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed font-medium">
                  Prompt Aurora in the chat to analyze your requirements and document your custom <span className="font-bold text-indigo-500">Solution Design</span>, forms, workflows, and modules.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                {artifacts.map((art) => {
                  const theme = getArtifactTileTheme(art);
                  const IconComponent = theme.icon;

                  return (
                    <div
                      key={art.id}
                      onClick={() => handleTileClick(art.id)}
                      className={`group p-4 rounded-2xl border transition-all cursor-pointer shadow-xs hover:shadow-md flex flex-col justify-between space-y-3 ${theme.bg} ${theme.border}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className={`p-2.5 rounded-xl ${theme.badge} shrink-0`}>
                          <IconComponent size={18} />
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenFullModal(art.id);
                            }}
                            className="p-1 rounded-lg bg-white/80 dark:bg-zinc-900/80 hover:bg-indigo-500/20 text-zinc-500 hover:text-indigo-500 border border-zinc-200/60 dark:border-zinc-800 transition-colors"
                            title="Expand to Full Screen Focus Mode"
                          >
                            <Maximize2 size={12} />
                          </button>
                          <span className="text-[9px] font-bold px-2 py-0.5 rounded-full uppercase bg-white/80 dark:bg-zinc-900/80 text-zinc-600 dark:text-zinc-300 border border-zinc-200/60 dark:border-zinc-800 shrink-0">
                            {theme.badgeLabel || art.type}
                          </span>
                        </div>
                      </div>

                      <div>
                        <h4 className="text-xs font-bold text-zinc-900 dark:text-white group-hover:text-indigo-500 transition-colors line-clamp-1">
                          {art.name}
                        </h4>
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium line-clamp-1 mt-0.5">
                          {art.description || theme.categoryLabel}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-zinc-200/40 dark:border-zinc-800/40 flex items-center justify-between text-[10px] font-bold text-zinc-400 group-hover:text-indigo-500">
                        <span>Click to preview</span>
                        <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}


            {/* Saved Studio Notes Section (NotebookLM Style) */}
            <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-800/60 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  <FileText size={14} className="text-indigo-500" /> Notes ({savedNotes.length})
                </span>
              </div>


              {savedNotes.length === 0 ? (
                <div className="p-4 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl text-center text-xs text-zinc-400">
                  No saved notes yet. Click <span className="font-bold text-indigo-500">Save to note</span> under any AI response to pin key decisions here!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {savedNotes.map((note) => (
                    <div
                      key={note.id}
                      className="p-3 bg-white/80 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl transition-all shadow-xs flex items-center justify-between relative group"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 pr-2">
                        <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 shrink-0 mt-0.5">
                          <FileText size={13} />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-zinc-900 dark:text-white truncate" title={note.title}>
                            {note.title}
                          </h4>
                          <span className="text-[9.5px] text-zinc-400 font-medium block mt-0.5">
                            {note.createdAt}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onConvertToSource && (
                          <button
                            onClick={() => onConvertToSource(note.title, note.text)}
                            className="p-1 rounded-lg bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500/20 transition-all text-[10px] font-bold cursor-pointer"
                            title="Convert note into Context Source"
                          >
                            + Context
                          </button>
                        )}
                        {onDeleteNote && (
                          <button
                            onClick={() => onDeleteNote(note.id)}
                            className="p-1 rounded-lg bg-zinc-100 hover:bg-rose-500/10 text-zinc-400 hover:text-rose-500 dark:bg-zinc-800 transition-colors cursor-pointer"
                            title="Delete Note"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>

                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Detailed Interactive Artifact Previewer View */
        <div className="flex-1 flex flex-col min-h-0 space-y-4">
          {/* Header Action Bar with Back to Studio Tiles button & Maximize */}
          <div className="flex items-center justify-between pb-3 border-b border-zinc-200/60 dark:border-white/5 shrink-0">
            <button
              onClick={() => setViewMode('grid')}
              className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to Studio Grid</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleOpenFullModal()}
                className="px-2.5 py-1 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500 border border-indigo-500/20 text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                title="Expand Preview to Full-Screen Focus Mode"
              >
                <Maximize2 size={13} />
                <span>Full Preview</span>
              </button>

              {onConvertToSource && activeArtifact && (
                <button
                  onClick={() => onConvertToSource(`Artifact Spec: ${activeArtifact.name}`, JSON.stringify(activeArtifact.content, null, 2))}
                  className="px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-zinc-600 dark:text-zinc-300 text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                  title="Pin this active artifact spec into Context & Inputs as a Source"
                >
                  <FileText size={12} />
                  <span>Convert to Source</span>
                </button>
              )}

              <button
                onClick={handleOpenDedicatedBuilder}
                className="px-3 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] transition-all flex items-center gap-1 cursor-pointer shadow-sm"
              >
                <span>Open in Dedicated Studio</span>
                <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Detailed Artifact Viewport */}
          <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
            {renderArtifactBodyContent(activeArtifact)}
          </div>
        </div>
      )}

      {/* FULL-SCREEN FOCUS MODAL (IMMERSIVE CANVAS PREVIEW FOR ALL 12 BUILDERS) */}
      {isFullModalOpen && activeArtifact && (
        <div className="fixed inset-0 z-[10000] bg-zinc-950/95 backdrop-blur-2xl flex flex-col p-6 space-y-4 overflow-hidden font-sans">
          {/* Modal Header Bar */}
          <div className="flex items-center justify-between py-3 px-5 bg-zinc-900/90 border border-zinc-800 rounded-2xl shadow-xl shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                <Sparkles size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-white">{activeArtifact.name}</h3>
                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                    {activeArtifact.type} BUILDER
                  </span>
                </div>
                <p className="text-xs text-zinc-400 font-medium">
                  {activeArtifact.description || 'Full-Screen Interactive Preview Canvas'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsDrivePickerOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 hover:from-teal-500 hover:to-indigo-500 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <HardDrive size={14} />
                <span>Save to Drive</span>
              </button>

              <button
                onClick={handleOpenDedicatedBuilder}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <span>Open in Dedicated Studio</span>
                <ArrowRight size={14} />
              </button>

              <button
                onClick={() => setIsFullModalOpen(false)}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors cursor-pointer ml-2"
                title="Close Full Preview (Esc)"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Full-Bleed Canvas Viewport Area */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 min-h-0">
            {renderArtifactBodyContent(activeArtifact, true)}
          </div>

          {/* Floating AI Prompt Bar at Bottom of Full-Screen Modal */}
          <div className="shrink-0 max-w-2xl mx-auto w-full">
            <form onSubmit={handleSendFloatingPrompt} className="relative flex items-center">
              <Sparkles size={16} className="absolute left-4 text-indigo-400" />
              <input
                type="text"
                value={floatingPrompt}
                onChange={(e) => setFloatingPrompt(e.target.value)}
                placeholder={`Prompt AI to refine or modify "${activeArtifact.name}"...`}
                className="w-full pl-11 pr-24 py-3 bg-zinc-900/90 border border-indigo-500/40 rounded-2xl text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 transition-all shadow-2xl"
              />
              <button
                type="submit"
                className="absolute right-2 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
              >
                <span>Prompt</span>
                <Send size={12} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Aurora Drive Destination Folder Selection Modal */}
      <DrivePickerModal
        isOpen={isDrivePickerOpen}
        onClose={() => setIsDrivePickerOpen(false)}
        onSelectFolder={handleSaveToDrive}
        title="Save Solution Design to Aurora Drive"
        confirmLabel="Save Document Here"
      />

    </div>
  );
};

