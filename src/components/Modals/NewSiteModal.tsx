import React, { useState } from 'react';
import {
  X,
  Layers,
  LayoutGrid,
  Cpu,
  ArrowRight,
  ArrowLeft,
  Search,
  Sparkles,
  Globe,
  Network,
  BookOpen,
  Headphones,
  Wand2,
  Palette,
} from 'lucide-react';

import { useNavigate } from 'react-router-dom';
import { Site, SitePage } from '../../services/siteService';
import { executeServerCompletion } from '../../services/aiService';
import { useBrandKits } from '../../hooks/useBrandKits';
import { usePlatform } from '../../hooks/usePlatform';
import { queryTemplateCatalog, getTemplateById, getCachedTemplateCatalog } from '../../services/templateService';
import { toast } from 'sonner';
import { AuroraModal } from '../UI/AuroraModal';
import { AuroraSpinner } from '../UI/Primitives';

interface NewSiteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSiteCreated?: (newSite: Site) => void;
}

interface SiteTemplate {
  id: string;
  name: string;
  category: 'internal' | 'external' | 'public';
  type: string;
  description: string;
  icon: React.ElementType;
  pageCount: number;
  pages: any[];
}

export const SITE_TEMPLATES: SiteTemplate[] = [
  {
    id: 'tpl-intranet',
    name: 'Corporate Intranet Hub',
    category: 'internal',
    type: 'Intranet Hub',
    description: 'Central organizational hub for corporate announcements, company policies, employee directory, and intake forms.',
    icon: Network,
    pageCount: 3,
    pages: [
      {
        id: 'p-home',
        title: 'Home',
        slug: '/',
        description: 'Main corporate portal overview.',
        isHome: true,
        widgets: [
          { id: 'w-1', type: 'hero', enabled: true, title: 'Welcome to Corporate Intranet', subtitle: 'Central company news, resources, and triage.' },
          { id: 'w-2', type: 'announcements', enabled: true, title: 'Company Bulletins & Updates' }
        ]
      },
      {
        id: 'p-services',
        title: 'Services & Knowledge',
        slug: '/services',
        description: 'Knowledge base and team documentation.',
        isHome: false,
        widgets: [
          { id: 'w-3', type: 'kb_search', enabled: true, title: 'Search Organizational Knowledge Base' }
        ]
      },
      {
        id: 'p-contact',
        title: 'Support & Contact',
        slug: '/contact',
        description: 'IT support ticket intake.',
        isHome: false,
        widgets: [
          { id: 'w-4', type: 'ticket_form', enabled: true, title: 'Submit Support Ticket' }
        ]
      }
    ]
  },
  {
    id: 'tpl-support',
    name: 'Client Support & Ticket Portal',
    category: 'external',
    type: 'Customer Portal',
    description: 'External customer portal with ticket submission, live chat assistant, knowledge base search, and SLA health monitor.',
    icon: Headphones,
    pageCount: 3,
    pages: [
      {
        id: 'p-support-home',
        title: 'Support Center',
        slug: '/',
        description: 'Customer support homepage.',
        isHome: true,
        widgets: [
          { id: 'w-s1', type: 'hero', enabled: true, title: 'Customer Support Portal', subtitle: 'How can we help your team today?' },
          { id: 'w-s2', type: 'kb_search', enabled: true, title: 'Search Knowledge Base' },
          { id: 'w-s3', type: 'status_widget', enabled: true, title: 'Live Service Status' }
        ]
      },
      {
        id: 'p-new-ticket',
        title: 'Submit Ticket',
        slug: '/submit-ticket',
        description: 'Submit technical support ticket.',
        isHome: false,
        widgets: [
          { id: 'w-s4', type: 'ticket_form', enabled: true, title: 'Customer Support Ticket Intake' }
        ]
      },
      {
        id: 'p-status',
        title: 'System Uptime Status',
        slug: '/status',
        description: 'Platform uptime and incident updates.',
        isHome: false,
        widgets: [
          { id: 'w-s5', type: 'status_widget', enabled: true, title: 'Real-time Infrastructure Status' }
        ]
      }
    ]
  },
  {
    id: 'tpl-kb',
    name: 'Engineering Knowledge Base',
    category: 'internal',
    type: 'Knowledge Base',
    description: 'Technical documentation, architecture decision records (ADRs), API guidelines, and developer onboarding materials.',
    icon: BookOpen,
    pageCount: 3,
    pages: [
      {
        id: 'p-eng-home',
        title: 'Developer Portal',
        slug: '/',
        description: 'Engineering docs homepage.',
        isHome: true,
        widgets: [
          { id: 'w-k1', type: 'hero', enabled: true, title: 'Engineering Knowledge Base', subtitle: 'Architecture specs, API references, and developer guidelines.' },
          { id: 'w-k2', type: 'kb_search', enabled: true, title: 'Search Technical Docs' }
        ]
      },
      {
        id: 'p-api-docs',
        title: 'API Specifications',
        slug: '/api-docs',
        description: 'REST and GraphQL API specifications.',
        isHome: false,
        widgets: [
          { id: 'w-k3', type: 'hero', enabled: true, title: 'API & Webhooks Specifications', subtitle: 'Authentication tokens, rate limits, and payload schemas.' }
        ]
      },
      {
        id: 'p-status',
        title: 'Health & Latency',
        slug: '/system-health',
        description: 'Cluster health and latency stats.',
        isHome: false,
        widgets: [
          { id: 'w-k4', type: 'status_widget', enabled: true, title: 'API Latency & Uptime' }
        ]
      }
    ]
  },
  {
    id: 'tpl-landing',
    name: 'Product Launch Landing Page',
    category: 'public',
    type: 'Landing Page',
    description: 'High-impact marketing microsite for capturing customer pre-registrations, product feature highlights, and email signups.',
    icon: Globe,
    pageCount: 2,
    pages: [
      {
        id: 'p-land-home',
        title: 'Product Showcase',
        slug: '/',
        description: 'Product launch landing page.',
        isHome: true,
        widgets: [
          { id: 'w-l1', type: 'hero', enabled: true, title: 'Next-Generation Aurora Platform', subtitle: 'Empower your enterprise with autonomous workflow execution.' },
          { id: 'w-l2', type: 'announcements', enabled: true, title: 'Release Notes & Product Updates' }
        ]
      },
      {
        id: 'p-signup',
        title: 'Request Early Access',
        slug: '/access',
        description: 'VIP early access intake form.',
        isHome: false,
        widgets: [
          { id: 'w-l3', type: 'ticket_form', enabled: true, title: 'Request Enterprise Demo' }
        ]
      }
    ]
  }
];

export const NewSiteModal: React.FC<NewSiteModalProps> = ({ isOpen, onClose, onSiteCreated }) => {
  const navigate = useNavigate();
  const { brandKits, defaultBrandKit, resolveBrandTokens } = useBrandKits();
  const [view, setView] = useState<'choices' | 'blank_form' | 'templates' | 'ai_prompt'>('choices');

  // Blank Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'internal' | 'external' | 'public'>('internal');
  const [type, setType] = useState('Intranet Hub');
  const [domain, setDomain] = useState('');
  const [selectedBrandId, setSelectedBrandId] = useState<string>('');

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');

  // AI Prompt State
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const { tenant } = usePlatform();
  const [templates, setTemplates] = useState<SiteTemplate[]>(() => {
    const cached = getCachedTemplateCatalog({ builderType: 'SITE', includePayload: true }, tenant?.id);
    if (cached?.templates && cached.templates.length > 0) {
      return cached.templates.map(t => {
        const p = (t.payload || t.schemaPayload) || {};
        return {
          id: t.id,
          name: t.name,
          category: (t.category || 'internal') as any,
          type: p.type || t.category || 'Intranet Hub',
          description: t.description,
          icon: Network,
          pageCount: p.pages?.length || 1,
          pages: p.pages || []
        };
      });
    }
    return SITE_TEMPLATES;
  });

  // Reset modal state and load templates when opened
  React.useEffect(() => {
    if (isOpen) {
      setView('choices');
      setName('');
      setDescription('');
      setCategory('internal');
      setType('Intranet Hub');
      setDomain('');
      setSelectedBrandId(defaultBrandKit?.id || '');
      setAiPrompt('');
      setSearchQuery('');

      queryTemplateCatalog({ builderType: 'SITE', includePayload: true }, undefined, tenant?.id)
        .then(async (res) => {
          if (res.templates && res.templates.length > 0) {
            const loaded: SiteTemplate[] = await Promise.all(
              res.templates.map(async (t) => {
                const full = await getTemplateById(t.id, undefined, tenant?.id);
                const p = full?.payload || {};
                return {
                  id: t.id,
                  name: t.name,
                  category: (t.category || 'internal') as any,
                  type: p.type || t.category || 'Intranet Hub',
                  description: t.description,
                  icon: Network,
                  pageCount: p.pages?.length || 1,
                  pages: p.pages || []
                };
              })
            );
            setTemplates(loaded);
          }
        })
        .catch((err) => {
          console.warn('[NewSiteModal] Failed to load remote site templates, using local fallback:', err);
        });
    }
  }, [isOpen, defaultBrandKit, tenant?.id]);

  const filteredTemplates = templates.filter(t => 
    t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleCreateBlank = () => {
    if (!name.trim()) {
      toast.error('Please enter a Site Name.');
      return;
    }
    const generatedDomain = domain.trim() || `${name.toLowerCase().replace(/\s+/g, '-')}.aurora.internal`;
    const brandTokens = resolveBrandTokens(selectedBrandId || defaultBrandKit?.id);
    
    const draftSite: Partial<Site> = {
      id: 'new',
      name,
      description: description || 'Custom enterprise site portal.',
      category,
      type,
      domain: generatedDomain,
      status: 'active',
      access: category === 'public' ? 'Public' : 'Authenticated',
      brandId: selectedBrandId || defaultBrandKit?.id || undefined,
      branding: {
        accentColor: brandTokens.accentColor || '#3b82f6',
        logoUrl: brandTokens.logoLight || brandTokens.logoDark || '',
        headerTitle: name,
        footerText: `Powered by ${brandTokens.brandName || 'Aurora Platform'}`,
        headerLayout: 'top_right',
        fontFamily: (brandTokens.headingFont?.toLowerCase().includes('outfit') ? 'outfit' : brandTokens.headingFont?.toLowerCase().includes('mono') ? 'mono' : 'sans') as any
      },
      pages: [
        {
          id: `p-home-${Date.now()}`,
          title: 'Home',
          slug: '/',
          description: 'Main portal homepage.',
          isHome: true,
          parentId: null,
          widgets: [
            { id: `w-hero-${Date.now()}`, type: 'hero', enabled: true, title: `Welcome to ${name}`, subtitle: description || 'Portal home page.' }
          ]
        }
      ]
    };

    onClose();
    navigate('/workspace/settings/builder/site/new', { state: { draftSite } });
    toast.success(`Created blank site draft for "${name}".`);
  };

  const handleInstallTemplate = (template: SiteTemplate) => {
    const brandTokens = resolveBrandTokens(selectedBrandId || defaultBrandKit?.id);
    const draftSite: Partial<Site> = {
      id: 'new',
      name: template.name,
      description: template.description,
      category: template.category,
      type: template.type,
      domain: `${template.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.aurora.app`,
      status: 'draft',
      access: template.category === 'public' ? 'Public' : 'Authenticated',
      brandId: selectedBrandId || defaultBrandKit?.id || undefined,
      branding: {
        accentColor: brandTokens.accentColor || (template.category === 'public' ? '#10b981' : template.category === 'external' ? '#f59e0b' : '#4f46e5'),
        logoUrl: brandTokens.logoLight || brandTokens.logoDark || '',
        headerTitle: template.name,
        footerText: `© ${new Date().getFullYear()} ${brandTokens.brandName || template.name}`,
        headerLayout: 'top_right'
      },
      pages: template.pages
    };

    onClose();
    navigate('/workspace/settings/builder/site/new', { state: { draftSite } });
    toast.success(`Loaded "${template.name}" template into Sites Studio.`);
  };

  const handleGenerateAI = async () => {
    if (!aiPrompt.trim()) {
      toast.error('Please describe the site or portal you want to create.');
      return;
    }
    setAiGenerating(true);
    try {
      const brandTokens = resolveBrandTokens(selectedBrandId || defaultBrandKit?.id);
      const systemInstruction = `You are Aurora Sites Studio AI. Return ONLY valid JSON (no markdown fences) matching this schema:
{
  "name": "Short clear site name",
  "description": "1-sentence summary",
  "category": "public" | "external" | "internal",
  "type": "Customer Portal" | "Knowledge Base" | "Landing Page" | "Intranet Hub" | "Partner Hub",
  "access": "Public" | "Authenticated",
  "accentColor": "#4f46e5",
  "pages": [
    {
      "id": "page-home",
      "title": "Home",
      "slug": "/",
      "description": "Main page",
      "isHome": true,
      "visibility": "public",
      "widgets": [
        { "id": "w-1", "type": "hero", "enabled": true, "title": "Headline", "subtitle": "Subheadline" }
      ]
    }
  ]
}
Allowed widget types: hero, announcements, kb_search, ticket_form, form_embed, record_grid, status_tracker, live_chat, feature_grid, faq_accordion, cta_strip, heading_block, text_paragraph.
Generate 2 to 4 realistic pages with 2 to 3 enabled widgets each tailored to the user's request.`;

      const raw = await executeServerCompletion(
        `Create an Aurora site blueprint for: ${aiPrompt.trim()}`,
        systemInstruction,
        'application/json',
        undefined,
        'ai:site_generator'
      );

      const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      const siteName = String(parsed.name || 'New Portal').trim();
      const pages: SitePage[] = Array.isArray(parsed.pages) && parsed.pages.length > 0
        ? parsed.pages.map((p: any, idx: number) => ({
            id: p.id || `p-ai-${Date.now()}-${idx}`,
            title: p.title || (idx === 0 ? 'Home' : `Page ${idx + 1}`),
            slug: p.slug || (idx === 0 ? '/' : `/page-${idx + 1}`),
            description: p.description || '',
            isHome: idx === 0 ? true : Boolean(p.isHome),
            visibility: p.visibility || 'public',
            parentId: null as string | null,
            widgets: Array.isArray(p.widgets)
              ? p.widgets.map((w: any, wIdx: number) => ({
                  id: w.id || `w-ai-${Date.now()}-${idx}-${wIdx}`,
                  type: w.type || 'hero',
                  enabled: w.enabled !== false,
                  title: w.title || 'Section',
                  subtitle: w.subtitle || ''
                }))
              : []
          }))
        : [
            {
              id: `p-ai-home-${Date.now()}`,
              title: 'Home',
              slug: '/',
              description: 'Home page',
              isHome: true,
              visibility: 'public',
              parentId: null,
              widgets: [{ id: `w-ai-1`, type: 'hero', enabled: true, title: siteName, subtitle: aiPrompt.trim() }]
            }
          ];

      const draftSite: Partial<Site> = {
        id: 'new',
        name: siteName,
        description: parsed.description || aiPrompt.trim(),
        category: ['internal', 'external', 'public'].includes(parsed.category) ? parsed.category : 'external',
        type: parsed.type || 'Customer Portal',
        domain: `${siteName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.aurora.app`,
        status: 'draft',
        access: parsed.access === 'Authenticated' ? 'Authenticated' : 'Public',
        brandId: selectedBrandId || defaultBrandKit?.id || undefined,
        branding: {
          accentColor: brandTokens.accentColor || parsed.accentColor || '#4f46e5',
          logoUrl: brandTokens.logoLight || brandTokens.logoDark || '',
          headerTitle: siteName,
          footerText: `© ${new Date().getFullYear()} ${brandTokens.brandName || siteName}`,
          headerLayout: 'top_right'
        },
        navConfig: pages.map((p, i) => ({ id: `nav-${i + 1}`, label: p.title, path: p.slug })),
        pages,
        pagesConfig: pages
      };

      toast.success(`Generated "${siteName}" draft with Aurora AI.`);
      onClose();
      navigate('/workspace/settings/builder/site/new', { state: { draftSite } });
    } catch (err: any) {
      toast.error(err.message || 'Aurora AI could not generate the site. Please try again.');
    } finally {
      setAiGenerating(false);
    }
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-4xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[88vh]"
    >
      {/* Modal Header */}
      <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Sparkles size={18} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
              {view === 'templates'
                ? 'Site & Portal Library'
                : view === 'blank_form'
                ? 'Configure Blank Site'
                : view === 'ai_prompt'
                ? 'Build Site with AI'
                : 'Create New Site or Portal'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {view === 'templates'
                ? 'Pick a pre-configured site blueprint to deploy into your workspace.'
                : view === 'blank_form'
                ? 'Set up basic name and domain details to open Sites Studio.'
                : view === 'ai_prompt'
                ? 'Describe your site or portal and Aurora AI will generate a ready-to-edit draft.'
                : 'Choose how you want to start your new site or portal.'}
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title="Close modal"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body content */}
      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
        {/* VIEW 1: CHOICES GRID */}
        {view === 'choices' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Blank Canvas */}
            <div
              onClick={() => setView('blank_form')}
              className="group relative rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Layers size={18} />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/25 text-[11px] font-medium">
                    Manual
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Start Blank</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1">
                    Take total control. Build custom pages, widgets, navigation, and theme styles step-by-step.
                  </p>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center text-xs font-medium text-emerald-600 dark:text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                <span>Start Blank Canvas</span>
                <ArrowRight size={14} className="ml-1.5" />
              </div>
            </div>

            {/* 2. Template Library */}
            <div
              onClick={() => setView('templates')}
              className="group relative rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <LayoutGrid size={18} />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/25 text-[11px] font-medium">
                    Prebuilt
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Start from Template</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1">
                    Select from pre-configured site blueprints (Intranet Hub, Client Portal, KB) and customize.
                  </p>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center text-xs font-medium text-amber-600 dark:text-amber-400 group-hover:translate-x-0.5 transition-transform">
                <span>Browse Templates</span>
                <ArrowRight size={14} className="ml-1.5" />
              </div>
            </div>

            {/* 3. AI Architect */}
            <div
              onClick={() => setView('ai_prompt')}
              className="group relative rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Cpu size={18} />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/25 text-[11px] font-medium">
                    AI Powered
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Build with AI</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1">
                    Describe your portal vision in plain English and let Aurora AI generate schema and pages for you.
                  </p>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                <span>Generate with AI</span>
                <ArrowRight size={14} className="ml-1.5" />
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: BLANK FORM */}
        {view === 'blank_form' && (
          <div className="space-y-4">
            <button
              onClick={() => setView('choices')}
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>Back to Options</span>
            </button>

            <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Site / Portal Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Employee Operations Handbook"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  placeholder="Provide a short summary of this site's purpose..."
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="internal">Internal (Employee Hub)</option>
                    <option value="external">External (Client Portal)</option>
                    <option value="public">Public (Marketing Site)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    URL Path / Domain
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. ops.aurora.internal"
                    value={domain}
                    onChange={e => setDomain(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm font-mono text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Brand Profile Selector */}
              {brandKits.length > 0 && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    <Palette size={13} className="text-indigo-600 dark:text-indigo-400" />
                    <span>Brand Profile / Theme</span>
                  </label>
                  <select
                    value={selectedBrandId}
                    onChange={e => setSelectedBrandId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    {brandKits.map(brand => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name} {brand.isDefault ? '(Default)' : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Automatically applies brand logos, color tokens, typography scales, and footer copyright.
                  </p>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  onClick={handleCreateBlank}
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
                >
                  <Layers size={15} />
                  <span>Create Blank Site & Open Studio</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 3: TEMPLATES */}
        {view === 'templates' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <button
                onClick={() => setView('choices')}
                className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>Back to Options</span>
              </button>

              <div className="relative w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
                <input
                  type="text"
                  placeholder="Search templates..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-1.5 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[52vh] overflow-y-auto pr-1 custom-scrollbar">
              {filteredTemplates.map(template => {
                const TemplateIcon = template.icon;

                return (
                  <div
                    key={template.id}
                    className="rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm flex flex-col justify-between gap-4 transition-all"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <TemplateIcon size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">{template.name}</h4>
                          <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 capitalize">
                            {template.category}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1 line-clamp-2">
                          {template.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {template.pageCount} pages pre-configured
                      </span>
                      <button
                        onClick={() => handleInstallTemplate(template)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Use Template</span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 4: AI PROMPT */}
        {view === 'ai_prompt' && (
          <div className="space-y-4">
            <button
              onClick={() => setView('choices')}
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>Back to Options</span>
            </button>

            <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                <Wand2 size={16} />
                <span className="text-sm font-semibold text-zinc-900 dark:text-white">Describe Your Site or Portal Vision</span>
              </div>

              <textarea
                rows={4}
                placeholder="e.g. Build an Incident Triage Portal with a support ticket intake form, live latency health monitor, and knowledge base search..."
                value={aiPrompt}
                onChange={e => setAiPrompt(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                autoFocus
              />

              {/* Suggestion Chips */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Example prompts:</span>
                <div className="flex flex-wrap gap-2">
                  {[
                    'IT Helpdesk with Ticket Intake Form and Knowledge Base Search',
                    'Executive Dashboard Portal with Status Monitor and News Bulletins',
                    'Customer Feedback & Product Survey Portal'
                  ].map((prompt, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setAiPrompt(prompt)}
                      className="px-2.5 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500 text-zinc-700 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs rounded-lg transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={handleGenerateAI}
                  disabled={aiGenerating}
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {aiGenerating ? <AuroraSpinner size={15} /> : <Sparkles size={15} />}
                  <span>{aiGenerating ? 'Generating Site with AI...' : 'Generate Site with AI'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AuroraModal>
  );
};
