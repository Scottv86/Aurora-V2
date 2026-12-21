import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { BuilderSaveButton } from './Builders/Common/BuilderSaveButton';
import {
  StudioArtifactDetailsModal,
  StudioArtifactDetailsValues,
  isPlaceholderArtifactName,
  useArtifactDetailsGuard,
} from './Builders/Common/StudioArtifactDetailsModal';
import {
  StudioLifecycleToolbar,
  StudioVersionBadge,
} from './Builders/Common/StudioLifecycleControls';
import { StudioAICopilotDrawer } from './Builders/Common/StudioAICopilotDrawer';
import { useStudioLifecycle } from '../hooks/useStudioLifecycle';
import {
  Plus,
  X,
  Variable,
  Type as TypeIcon,
  Sparkles,
  Mail,
  FileText,
  Globe,
  MessageSquare,
  Smartphone,
  Monitor,
  Tablet,
  Layers,
  Check,
  Sun,
  Moon,
  Sliders,
  Printer,
  RotateCcw,
  Tag,
  Building2,
  Users,
  Calendar,
  Boxes,
  Search,
  Zap,
  Filter,
  ChevronDown,
  Database,
  Pencil,
  Undo2,
  Redo2,
  Copy,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Eye,
  Palette,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { StudioDeviceFrame } from './Builders/Common/StudioDeviceFrame';
import {
  DocumentTemplate,
  ContentType,
  ContentMetadata,
  ContentBlock,
  ContentBlockType,
  ContentBlockCondition,
} from '../types/platform';
import { DocumentService } from '../services/documentService';
import { usePlatform } from '../hooks/usePlatform';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useBrandKits } from '../hooks/useBrandKits';
import { getSharedSocket } from '../lib/socketClient';
import { sanitizeHtml } from '../lib/sanitizeHtml';
import { API_BASE_URL } from '../config';
import { toast } from 'sonner';
import { UnsavedChangesModal } from './Common/UnsavedChangesModal';
import { BuilderOverlayShell, useBuilderExit } from './Builders/Common/BuilderOverlayShell';
import { BlockCanvas } from './ContentBuilder/BlockCanvas';
import { BlockSettingsDrawer } from './ContentBuilder/BlockSettingsDrawer';
import { BLOCK_TYPE_ICONS } from './ContentBuilder/BlockInserter';
import {
  compileBlocksToHTML,
  createBlock,
  createDefaultBlocksForType,
  parseHTMLToInitialBlocks,
  FONT_FAMILIES,
  CONTENT_BLOCK_REGISTRY,
  getFontFamilyCSS,
  evaluateMergePipes,
} from './ContentBuilder/contentCompiler';

export interface DocumentTemplateBuilderProps {
  template?: DocumentTemplate;
  initialType?: ContentType;
  moduleId?: string;
  onSave?: (template: DocumentTemplate) => void;
  onCancel?: () => void;
  /** In-context Solution Studio draft mode */
  draftMode?: boolean;
  initialDraft?: Partial<DocumentTemplate>;
  onSaveDraft?: (draft: Partial<DocumentTemplate>) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  draftModules?: Array<{
    id: string;
    name: string;
    fields?: Array<{ name?: string; key?: string; label?: string; type?: string }>;
  }>;
  draftBrandKits?: Array<{
    id: string;
    name: string;
    colors?: any;
    assets?: any;
    styling?: any;
  }>;
}

const CHANNEL_OPTIONS: Array<{ id: ContentType; label: string; icon: React.ElementType }> = [
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'letter', label: 'Letter / PDF', icon: FileText },
  { id: 'page', label: 'Portal Page', icon: Globe },
  { id: 'message', label: 'SMS / Message', icon: MessageSquare },
];

const PIPE_PRESETS = [
  { id: 'none', label: 'As-is (No formatting)', suffix: '', description: 'Direct value' },
  { id: 'currency', label: 'Currency ($)', suffix: " | currency:'USD'", description: '$12,450.00' },
  { id: 'date_long', label: 'Date (Long)', suffix: " | date:'long'", description: 'September 7, 2026' },
  { id: 'date_short', label: 'Date (Short)', suffix: " | date:'short'", description: 'Sep 7, 2026' },
  { id: 'uppercase', label: 'Uppercase', suffix: ' | uppercase', description: 'UPPERCASE' },
  { id: 'capitalize', label: 'Title Case', suffix: ' | capitalize', description: 'Title Case' },
  { id: 'default', label: 'Fallback Value', suffix: " | default:'Valued Client'", description: 'Text if empty' },
  { id: 'percent', label: 'Percentage (%)', suffix: ' | percent', description: '15.0%' },
  { id: 'number', label: 'Number (2 decimals)', suffix: ' | number:2', description: '1,250.00' },
];

export const DocumentTemplateBuilder: React.FC<DocumentTemplateBuilderProps> = ({
  template: templateProp,
  initialType = 'letter',
  moduleId: initialModuleIdProp,
  onSave,
  onCancel,
  draftMode = false,
  initialDraft,
  onSaveDraft,
  onDirtyChange,
  draftModules,
  draftBrandKits,
}) => {
  const sourceTemplate = (draftMode && initialDraft ? initialDraft : templateProp) as
    | Partial<DocumentTemplate>
    | undefined;

  const { tenant, user, modules: workspaceModules, setIsBuilderFullscreen } = usePlatform();
  const { session } = useAuth();
  const { theme } = useTheme();
  const { brandKits: workspaceBrandKits, defaultBrandKit } = useBrandKits();

  const availableModules = useMemo(() => {
    if (draftMode && Array.isArray(draftModules) && draftModules.length > 0) return draftModules;
    return (workspaceModules || []) as any[];
  }, [draftMode, draftModules, workspaceModules]);

  const availableBrandKits = useMemo(() => {
    if (draftMode && Array.isArray(draftBrandKits) && draftBrandKits.length > 0) return draftBrandKits;
    return (workspaceBrandKits || []) as any[];
  }, [draftMode, draftBrandKits, workspaceBrandKits]);

  // Fullscreen only in standalone mode
  useEffect(() => {
    if (draftMode) return;
    setIsBuilderFullscreen(true);
    return () => setIsBuilderFullscreen(false);
  }, [draftMode, setIsBuilderFullscreen]);

  // Primary template state
  const [name, setName] = useState(sourceTemplate?.name || '');
  const [description, setDescription] = useState(
    sourceTemplate?.description || (sourceTemplate?.metadata as any)?.description || ''
  );
  const [detailsModalMode, setDetailsModalMode] = useState<'create' | 'edit' | null>(() =>
    !draftMode && !sourceTemplate?.id && isPlaceholderArtifactName(sourceTemplate?.name, 'Content')
      ? 'create'
      : null
  );
  const [contentType, setContentType] = useState<ContentType>(
    (sourceTemplate?.type as ContentType) || initialType
  );
  const [status, setStatus] = useState<'draft' | 'published'>(
    String(sourceTemplate?.status || 'draft').toLowerCase() === 'published' ? 'published' : 'draft'
  );
  const [globalFont, setGlobalFont] = useState<string>(sourceTemplate?.fontFamily || 'Inter');
  const [linkedModuleId, setLinkedModuleId] = useState<string>(
    sourceTemplate?.moduleId || initialModuleIdProp || ''
  );
  const [brandKitId, setBrandKitId] = useState<string>(sourceTemplate?.brandKitId || '');

  const activeBrandKit = useMemo(() => {
    if (brandKitId) {
      return availableBrandKits.find((b: any) => b.id === brandKitId) || defaultBrandKit || null;
    }
    return defaultBrandKit || null;
  }, [brandKitId, availableBrandKits, defaultBrandKit]);

  // Tabs & layout state (aligned with Module Studio)
  const [activeTab, setActiveTab] = useState<'design' | 'preview' | 'settings'>('design');
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [leftSidebarTab, setLeftSidebarTab] = useState<'blocks' | 'fields'>('blocks');
  const [blockSearchQuery, setBlockSearchQuery] = useState('');
  const [fieldSearchQuery, setFieldSearchQuery] = useState('');
  const [selectedPipePreset, setSelectedPipePreset] = useState<string>('none');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    module: true,
    people: true,
    tenant: true,
    today: true,
    items: false,
  });
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewMode, setPreviewMode] = useState<'dark' | 'light'>(() => theme || 'light');
  const [showAiCopilot, setShowAiCopilot] = useState(false);

  // Blocks + Undo/Redo history
  const [blocks, setBlocksState] = useState<ContentBlock[]>(() => {
    if (Array.isArray(sourceTemplate?.blocks) && sourceTemplate!.blocks!.length > 0) {
      return sourceTemplate!.blocks!;
    }
    if (sourceTemplate?.content && sourceTemplate.content.trim()) {
      return parseHTMLToInitialBlocks(
        sourceTemplate.content,
        (sourceTemplate.type as ContentType) || initialType || 'letter'
      );
    }
    return createDefaultBlocksForType((sourceTemplate?.type as ContentType) || initialType || 'letter');
  });
  const [undoStack, setUndoStack] = useState<ContentBlock[][]>([]);
  const [redoStack, setRedoStack] = useState<ContentBlock[][]>([]);

  const setBlocks = useCallback(
    (updater: ContentBlock[] | ((prev: ContentBlock[]) => ContentBlock[]), recordHistory = true) => {
      setBlocksState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (recordHistory && next !== prev) {
          setUndoStack((u) => [...u.slice(-29), prev]);
          setRedoStack([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setBlocksState((curr) => {
        setRedoStack((r) => [...r.slice(-29), curr]);
        return previous;
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setBlocksState((curr) => {
        setUndoStack((u) => [...u.slice(-29), curr]);
        return next;
      });
      return r.slice(0, -1);
    });
  }, []);

  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [showBlockSettings, setShowBlockSettings] = useState<boolean>(false);
  const [pendingChannelSwitch, setPendingChannelSwitch] = useState<ContentType | null>(null);

  useEffect(() => {
    if (theme) setPreviewMode(theme);
  }, [theme]);

  // Type-specific metadata
  const [metadata, setMetadata] = useState<ContentMetadata>(() => ({
    subject: sourceTemplate?.metadata?.subject || '',
    preheader: sourceTemplate?.metadata?.preheader || '',
    senderName: sourceTemplate?.metadata?.senderName || tenant?.name || 'Workspace Team',
    replyTo: sourceTemplate?.metadata?.replyTo || user?.email || '',
    paperSize: sourceTemplate?.metadata?.paperSize || 'A4',
    orientation: sourceTemplate?.metadata?.orientation || 'portrait',
    showLetterhead: sourceTemplate?.metadata?.showLetterhead ?? true,
    slug: sourceTemplate?.slug || sourceTemplate?.metadata?.slug || '',
    containerWidth: sourceTemplate?.metadata?.containerWidth || 'contained',
    seoTitle: sourceTemplate?.metadata?.seoTitle || '',
    channel: sourceTemplate?.metadata?.channel || 'sms',
    maxChars: sourceTemplate?.metadata?.maxChars || 160,
    ...sourceTemplate?.metadata,
  }));

  // Live Test Record Picker (loads real records from linked Module)
  const [liveRecords, setLiveRecords] = useState<any[]>([]);
  const [selectedTestRecordId, setSelectedTestRecordId] = useState<string>('');
  const [loadingLiveRecords, setLoadingLiveRecords] = useState(false);

  useEffect(() => {
    if (draftMode || !linkedModuleId || !tenant?.id) {
      setLiveRecords([]);
      setSelectedTestRecordId('');
      return;
    }
    let cancelled = false;
    setLoadingLiveRecords(true);
    (async () => {
      try {
        const { supabase } = await import('../lib/supabase');
        const { data } = await supabase.auth.getSession();
        const token = data?.session?.access_token || localStorage.getItem('aurora_token') || '';
        const res = await fetch(
          `${API_BASE_URL}/api/data/records?moduleId=${encodeURIComponent(linkedModuleId)}&limit=20`,
          {
            headers: {
              'x-tenant-id': tenant.id,
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          }
        );
        if (res.ok && !cancelled) {
          const rows = await res.json();
          setLiveRecords(Array.isArray(rows) ? rows : Array.isArray(rows?.records) ? rows.records : []);
        }
      } catch {
        // non-fatal
      } finally {
        if (!cancelled) setLoadingLiveRecords(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [draftMode, linkedModuleId, tenant?.id]);

  // Default preview test data
  const buildDefaultSampleData = useCallback(
    (): Record<string, any> => ({
      tenant_name: activeBrandKit?.name || tenant?.name || 'Acme Global',
      tenant_signer_name: user?.name || 'Alex Morgan',
      tenant_signer_title: 'Operations Director',
      'tenant.name': activeBrandKit?.name || tenant?.name || 'Acme Global',
      'tenant.phone': '+1 (800) 555-0199',
      'tenant.address': '100 Innovation Way, Suite 400',
      recipient_name: 'Sarah Jenkins',
      recipient_organization: 'Nexus Technologies Ltd',
      recipient_address: '452 Market Street, Suite 300',
      first_name: 'Sarah',
      last_name: 'Jenkins',
      name: 'Sarah Jenkins',
      email: 's.jenkins@nexustech.io',
      phone_number: '+1 (555) 234-5678',
      'contact.first_name': 'Sarah',
      'contact.last_name': 'Jenkins',
      'contact.email': 's.jenkins@nexustech.io',
      'contact.phone': '+1 (555) 234-5678',
      'contact.title': 'VP of Operations',
      'party.name': 'Sarah Jenkins',
      'party.email': 's.jenkins@nexustech.io',
      'party.organization': 'Nexus Technologies Ltd',
      'account.name': 'Nexus Technologies Ltd',
      'account.tier': 'Enterprise',
      'account.status': 'Active',
      'deal.title': 'Annual Enterprise Agreement',
      'deal.amount': '48500',
      'deal.stage': 'Closed Won',
      project_title: 'Enterprise Onboarding',
      status: 'Active',
      record_id: 'REC-2026-8492',
      'record.id': 'REC-2026-8492',
      createdAt: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      today_date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      'today.year': String(new Date().getFullYear()),
      'today.month': new Date().toLocaleDateString('en-US', { month: 'long' }),
      portal_url: '#',
      action_url: '#',
      unsubscribe_url: '#',
    }),
    [activeBrandKit?.name, tenant?.name, user?.name]
  );

  const [highlightVariables, setHighlightVariables] = useState(false);
  const [evaluateConditionLogic, setEvaluateConditionLogic] = useState(true);
  const [sampleData, setSampleData] = useState<Record<string, any>>(buildDefaultSampleData);
  const [testEmailTo, setTestEmailTo] = useState<string>(() => user?.email || '');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  // Live AI-to-Canvas sync: refresh template when unified Copilot updates it via manage_document_template
  useEffect(() => {
    if (draftMode || !sourceTemplate?.id || !tenant?.id) return;
    const effectiveToken = session?.access_token || localStorage.getItem('aurora_token') || '';
    if (!effectiveToken) return;
    const socket = getSharedSocket(effectiveToken, tenant.id);
    if (!socket) return;

    const handleTemplateUpdated = async (payload: any) => {
      if (payload?.id && payload.id !== sourceTemplate.id) return;
      try {
        const fresh = await DocumentService.getTemplate(tenant.id, sourceTemplate.id!);
        if (fresh.name) setName(fresh.name);
        if (fresh.description !== undefined) setDescription(fresh.description || '');
        if (fresh.type) setContentType(fresh.type);
        if (fresh.fontFamily) setGlobalFont(fresh.fontFamily);
        if (fresh.moduleId !== undefined) setLinkedModuleId(fresh.moduleId || '');
        if (fresh.brandKitId !== undefined) setBrandKitId(fresh.brandKitId || '');
        if (fresh.metadata && typeof fresh.metadata === 'object') setMetadata(fresh.metadata);
        if (Array.isArray(fresh.blocks) && fresh.blocks.length > 0) {
          setBlocks(fresh.blocks, false);
        }
        toast.success('Canvas updated by Aurora AI');
      } catch {
        // non-fatal
      }
    };

    socket.on('content_template_updated', handleTemplateUpdated);
    return () => {
      socket.off('content_template_updated', handleTemplateUpdated);
    };
  }, [draftMode, sourceTemplate?.id, tenant?.id, session?.access_token, setBlocks]);

  const handleSendTestEmail = async () => {
    if (!tenant?.id || !sourceTemplate?.id) {
      toast.error('Please save this template first before sending a test email.');
      return;
    }
    const target = (testEmailTo || user?.email || '').trim();
    if (!target || !target.includes('@')) {
      toast.error('Enter a valid email address.');
      return;
    }
    setSendingTestEmail(true);
    try {
      const res = await DocumentService.sendTestEmail(
        tenant.id,
        sourceTemplate.id,
        target,
        effectivePreviewData,
        brandKitId || undefined
      );
      toast.success(
        res.smtpSent
          ? `Test email sent to ${res.to}`
          : `Test email logged to Sent outbox for ${res.to} (connect SMTP in Settings → Mailbox for live delivery)`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send test email');
    } finally {
      setSendingTestEmail(false);
    }
  };

  const effectivePreviewData = useMemo(() => {
    if (!selectedTestRecordId) return sampleData;
    const rec = liveRecords.find((r) => r.id === selectedTestRecordId);
    if (!rec) return sampleData;
    const recData = rec.data && typeof rec.data === 'object' ? rec.data : rec;
    return {
      ...sampleData,
      ...recData,
      record_id: rec.id,
      'record.id': rec.id,
    };
  }, [selectedTestRecordId, liveRecords, sampleData]);

  const compiledPreviewHTML = useMemo(() => {
    return compileBlocksToHTML(blocks, {
      globalFont,
      data: effectivePreviewData,
      evaluateConditions: evaluateConditionLogic,
      highlightVariables,
    });
  }, [blocks, globalFont, effectivePreviewData, evaluateConditionLogic, highlightVariables]);

  // Dirty tracking
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const serializedTemplateState = useMemo(
    () =>
      JSON.stringify({
        name,
        description,
        blocks,
        globalFont,
        status,
        contentType,
        metadata,
        linkedModuleId,
        brandKitId,
      }),
    [name, description, blocks, globalFont, status, contentType, metadata, linkedModuleId, brandKitId]
  );
  const baselineSnapshotRef = useRef<string | null>(null);
  const lastTemplateIdRef = useRef<string | undefined>(sourceTemplate?.id);

  useEffect(() => {
    if (baselineSnapshotRef.current === null || lastTemplateIdRef.current !== sourceTemplate?.id) {
      baselineSnapshotRef.current = serializedTemplateState;
      lastTemplateIdRef.current = sourceTemplate?.id;
      setIsDirty(false);
      return;
    }
    const dirty = serializedTemplateState !== baselineSnapshotRef.current;
    setIsDirty(dirty);
    onDirtyChange?.(dirty);
  }, [serializedTemplateState, sourceTemplate?.id, onDirtyChange]);

  // Dynamic Data Fields Explorer (Linked Module + People & Org + Workspace + Dates + Line Items)
  const linkedModule = useMemo(
    () => availableModules.find((m: any) => m.id === linkedModuleId) || null,
    [availableModules, linkedModuleId]
  );

  const DATA_FIELD_GROUPS = useMemo(() => {
    const groups: Array<{
      id: string;
      title: string;
      icon: React.ElementType;
      fields: Array<{ key: string; label: string }>;
    }> = [];

    if (linkedModule) {
      const modFields = Array.isArray(linkedModule.fields) ? linkedModule.fields : [];
      if (modFields.length > 0) {
        groups.push({
          id: 'module',
          title: `${linkedModule.name} Fields`,
          icon: Database,
          fields: modFields.map((f: any) => ({
            key: f.key || f.name || f.id,
            label: f.label || f.name || f.key,
          })),
        });
      }
    }

    groups.push(
      {
        id: 'people',
        title: 'People & Organisations',
        icon: Users,
        fields: [
          { key: 'first_name', label: 'First Name' },
          { key: 'last_name', label: 'Last Name' },
          { key: 'recipient_name', label: 'Full Name' },
          { key: 'email', label: 'Email Address' },
          { key: 'phone_number', label: 'Phone Number' },
          { key: 'recipient_organization', label: 'Organisation Name' },
          { key: 'recipient_address', label: 'Billing Address' },
          { key: 'contact.title', label: 'Job Title' },
          { key: 'account.tier', label: 'Account Tier' },
          { key: 'deal.amount', label: 'Deal Amount' },
        ],
      },
      {
        id: 'tenant',
        title: 'Your Organisation',
        icon: Building2,
        fields: [
          { key: 'tenant_name', label: 'Organisation Name' },
          { key: 'tenant.phone', label: 'Support Phone' },
          { key: 'tenant.address', label: 'Office Address' },
          { key: 'tenant_signer_name', label: 'Signatory Name' },
          { key: 'tenant_signer_title', label: 'Signatory Title' },
        ],
      },
      {
        id: 'today',
        title: 'Dates & Record Info',
        icon: Calendar,
        fields: [
          { key: 'today_date', label: 'Today’s Date' },
          { key: 'createdAt', label: 'Created Date' },
          { key: 'today.year', label: 'Current Year' },
          { key: 'record_id', label: 'Record ID' },
          { key: 'status', label: 'Record Status' },
        ],
      },
      {
        id: 'items',
        title: 'Line Items (For Tables)',
        icon: Boxes,
        fields: [
          { key: 'item_name', label: 'Item Description' },
          { key: 'item_qty', label: 'Quantity' },
          { key: 'item_price', label: 'Unit Price' },
          { key: 'item_total', label: 'Line Total' },
        ],
      }
    );

    return groups;
  }, [linkedModule]);

  // Block Manipulation
  const handleUpdateBlockData = (id: string, newData: Record<string, any>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, data: { ...b.data, ...newData } } : b)));
  };

  const handleUpdateBlockStyles = (id: string, newStyles: Record<string, any>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, styles: { ...b.styles, ...newStyles } } : b)));
  };

  const handleUpdateBlockConditions = (id: string, newConditions: ContentBlockCondition) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, conditions: newConditions } : b)));
  };

  const handleInsertBlock = (type: ContentBlockType, atIndex?: number) => {
    const newBlock = createBlock(type);
    setBlocks((prev) => {
      if (typeof atIndex === 'number' && atIndex >= 0 && atIndex <= prev.length) {
        const next = [...prev];
        next.splice(atIndex, 0, newBlock);
        return next;
      }
      return [...prev, newBlock];
    });
    setSelectedBlockId(newBlock.id);
    const meta = CONTENT_BLOCK_REGISTRY.find((b) => b.type === type);
    toast.success(`Added ${meta?.label || type} block`);
  };

  const handleDuplicateBlock = (id: string) => {
    const idx = blocks.findIndex((b) => b.id === id);
    if (idx === -1) return;
    const original = blocks[idx];
    const duplicated: ContentBlock = {
      ...original,
      id: `blk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      data: JSON.parse(JSON.stringify(original.data)),
    };
    setBlocks((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, duplicated);
      return next;
    });
    setSelectedBlockId(duplicated.id);
  };

  const handleDeleteBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
    if (selectedBlockId === id) {
      setSelectedBlockId(null);
      setShowBlockSettings(false);
    }
  };

  const handleOpenSettings = (id: string) => {
    setSelectedBlockId(id);
    setShowBlockSettings(true);
    if (window.innerWidth < 1680) setShowAiCopilot(false);
  };

  // Fixed Merge Tag Insertion (supports text.html, heading.text, callout.message, hero_banner.subtitle, quote.text + clipboard)
  const handleInsertTag = (tag: string) => {
    navigator.clipboard?.writeText(tag).catch(() => {});
    if (selectedBlockId) {
      const activeBlock = blocks.find((b) => b.id === selectedBlockId);
      if (activeBlock) {
        if (activeBlock.type === 'text') {
          const currentHtml = activeBlock.data.html || '';
          const updatedHtml = currentHtml.endsWith('</p>')
            ? currentHtml.replace(/<\/p>$/, ` ${tag}</p>`)
            : `${currentHtml} ${tag}`;
          handleUpdateBlockData(selectedBlockId, { html: updatedHtml });
          toast.success(`Inserted ${tag} into text block`);
          return;
        }
        if (typeof activeBlock.data.text === 'string') {
          handleUpdateBlockData(selectedBlockId, { text: `${activeBlock.data.text} ${tag}`.trim() });
          toast.success(`Inserted ${tag}`);
          return;
        }
        if (typeof activeBlock.data.message === 'string') {
          handleUpdateBlockData(selectedBlockId, { message: `${activeBlock.data.message} ${tag}`.trim() });
          toast.success(`Inserted ${tag}`);
          return;
        }
        if (typeof activeBlock.data.subtitle === 'string') {
          handleUpdateBlockData(selectedBlockId, { subtitle: `${activeBlock.data.subtitle} ${tag}`.trim() });
          toast.success(`Inserted ${tag}`);
          return;
        }
      }
    }
    const newBlock = createBlock('text', { html: `<p>${tag}</p>` });
    setBlocks((prev) => [...prev, newBlock]);
    setSelectedBlockId(newBlock.id);
    toast.success(`Added text block with ${tag}`);
  };

  const copyMergeTag = (key: string) => {
    const pipe = PIPE_PRESETS.find((p) => p.id === selectedPipePreset);
    const tag = `{{${key}${pipe?.suffix || ''}}}`;
    handleInsertTag(tag);
    setCopiedTag(key);
    setTimeout(() => setCopiedTag(null), 1500);
  };

  const requestChannelChange = (newType: ContentType) => {
    if (newType === contentType) return;
    if (blocks.length > 0 && isDirty) {
      setPendingChannelSwitch(newType);
      return;
    }
    setContentType(newType);
    setBlocks(createDefaultBlocksForType(newType, activeBrandKit?.name || '{{tenant_name}}'));
    setSelectedBlockId(null);
    setShowBlockSettings(false);
  };

  const detailsGuard = useArtifactDetailsGuard('Content', name);

  const handleSave = useCallback(
    async (override?: StudioArtifactDetailsValues) => {
      if (!draftMode && !override) {
        const ok = detailsGuard.ensureNamed('saving', (vals) => {
          void handleSave(vals);
        });
        if (!ok) return;
      }
      const effectiveName = (override?.name ?? name).trim() || (draftMode ? 'Untitled Template' : '');
      const effectiveDescription = (override?.description ?? description).trim();
      if (!effectiveName) {
        toast.error('Please enter a template name');
        return;
      }

      const compiledHTML = compileBlocksToHTML(blocks, globalFont);
      const payload: Partial<DocumentTemplate> = {
        ...sourceTemplate,
        name: effectiveName,
        description: effectiveDescription,
        type: contentType,
        content: compiledHTML,
        blocks,
        fontFamily: globalFont,
        moduleId: linkedModuleId || undefined,
        brandKitId: brandKitId || undefined,
        slug: metadata.slug || undefined,
        metadata: { ...metadata },
        status: status === 'published' ? 'Published' : 'Draft',
        createdBy: user?.id || 'user',
      };

      if (draftMode) {
        onSaveDraft?.(payload);
        baselineSnapshotRef.current = serializedTemplateState;
        setIsDirty(false);
        onDirtyChange?.(false);
        toast.success('Draft template updated');
        return;
      }

      if (!tenant?.id) {
        toast.error('No active workspace selected');
        return;
      }

      setIsSaving(true);
      try {
        const savedTemplate = await DocumentService.saveTemplate(tenant.id, payload);
        baselineSnapshotRef.current = serializedTemplateState;
        setIsDirty(false);
        toast.success('Template saved');
        onSave?.(savedTemplate);
      } catch (error: any) {
        console.error('Error saving template:', error);
        toast.error(error?.message || 'Failed to save template');
      } finally {
        setIsSaving(false);
      }
    },
    [
      draftMode,
      detailsGuard,
      name,
      description,
      blocks,
      globalFont,
      sourceTemplate,
      contentType,
      linkedModuleId,
      brandKitId,
      metadata,
      status,
      user?.id,
      onSaveDraft,
      serializedTemplateState,
      onDirtyChange,
      tenant?.id,
      onSave,
    ]
  );

  // Keyboard shortcuts (Ctrl+S, Ctrl+Z, Ctrl+Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
        e.preventDefault();
        handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, handleUndo, handleRedo]);

  // Clean print-only PDF export (does not print Studio sidebars!)
  const handlePrintPdf = () => {
    const win = window.open('', '_blank', 'width=900,height=750');
    if (!win) {
      toast.error('Please allow pop-ups to print or save as PDF');
      return;
    }
    const pageRule =
      metadata.paperSize === 'Letter'
        ? `size: letter ${metadata.orientation || 'portrait'};`
        : `size: A4 ${metadata.orientation || 'portrait'};`;
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${name || 'Document'}</title>
  <style>
    @page { ${pageRule} margin: 16mm; }
    body { font-family: ${getFontFamilyCSS(globalFont)}; color: #18181b; line-height: 1.6; margin: 0; padding: 24px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>${sanitizeHtml(compiledPreviewHTML)}</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const handleCopyHtml = () => {
    navigator.clipboard
      ?.writeText(compiledPreviewHTML)
      .then(() => toast.success('Compiled HTML copied to clipboard'))
      .catch(() => toast.error('Could not copy HTML'));
  };

  const selectedBlock = useMemo(() => blocks.find((b) => b.id === selectedBlockId) || null, [blocks, selectedBlockId]);
  const compiledContent = useMemo(() => compileBlocksToHTML(blocks, globalFont), [blocks, globalFont]);
  const smsCharCount = compiledContent.replace(/<[^>]*>?/gm, '').trim().length;
  const smsSegments = Math.ceil(smsCharCount / (metadata.maxChars || 160)) || 1;

  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(() => onCancel?.());
  const requestClose = () => {
    if (isDirty) setShowUnsavedConfirm(true);
    else triggerExit(() => onCancel?.());
  };

  // Full snapshot including blocks, metadata, description, moduleId, brandKitId
  const contentLifecycle = useStudioLifecycle({
    studioType: 'content',
    artifactId: sourceTemplate?.id || null,
    artifactName: name || 'Untitled Template',
    isDirty,
    getSnapshot: () => ({
      name,
      description,
      contentType,
      status,
      globalFont,
      moduleId: linkedModuleId,
      brandKitId,
      metadata,
      blocks,
    }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.name !== undefined) setName(snap.name);
      if (snap.description !== undefined) setDescription(snap.description);
      if (snap.contentType) setContentType(snap.contentType);
      if (snap.globalFont) setGlobalFont(snap.globalFont);
      if (snap.status) setStatus(snap.status);
      if (snap.moduleId !== undefined) setLinkedModuleId(snap.moduleId || '');
      if (snap.brandKitId !== undefined) setBrandKitId(snap.brandKitId || '');
      if (snap.metadata && typeof snap.metadata === 'object') setMetadata(snap.metadata);
      if (Array.isArray(snap.blocks)) setBlocks(snap.blocks);
    },
    onPersistDraft: async () => {
      await handleSave();
    },
    onAfterDeploy: async () => {
      setStatus('published');
    },
  });

  const filteredRegistryBlocks = useMemo(() => {
    const q = blockSearchQuery.trim().toLowerCase();
    if (!q) return CONTENT_BLOCK_REGISTRY;
    return CONTENT_BLOCK_REGISTRY.filter(
      (b) => b.label.toLowerCase().includes(q) || b.description.toLowerCase().includes(q)
    );
  }, [blockSearchQuery]);

  const editorBody = (
    <div className="flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 h-full overflow-hidden">
      {/* 1. Module Studio–Aligned Top Header (h-12 standalone / h-11 draftMode) */}
      <div
        className={cn(
          'flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0 z-30 gap-2',
          draftMode ? 'h-11 px-3' : 'h-12 px-3.5'
        )}
      >
        {/* Left: Icon + Breadcrumb + Editable Title + Dirty + Version */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <FileText size={14} />
          </div>
          {!draftMode && (
            <>
              <span className="hidden xl:inline-flex items-center text-sm font-medium text-zinc-500 dark:text-zinc-400 tracking-tight whitespace-nowrap shrink-0">
                Content Studio
              </span>
              <span className="hidden xl:inline text-zinc-300 dark:text-zinc-700 text-sm shrink-0">/</span>
            </>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDetailsModalMode('edit')}
              title={description?.trim() ? `${name || 'Untitled Template'} — ${description.trim()}` : 'Edit template name & description'}
              className="group inline-flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-lg border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700/80 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer min-w-0 max-w-[220px]"
            >
              <span className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                {name?.trim() || 'Untitled Template'}
              </span>
              <Pencil
                size={12}
                className="shrink-0 text-zinc-400 opacity-50 group-hover:opacity-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-all"
              />
            </button>
            {isDirty && <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />}
            {!draftMode && <StudioVersionBadge lifecycle={contentLifecycle} />}
          </div>
        </div>

        {/* Center: Clean 3-Tab Navigation (Design | Preview | Settings) */}
        <div className="flex items-center gap-1">
          {[
            { id: 'design' as const, label: 'Design', icon: Layers },
            { id: 'preview' as const, label: 'Preview', icon: Eye },
            { id: 'settings' as const, label: 'Settings', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <Icon size={13} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: AI Copilot, Save, Lifecycle, Close */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowAiCopilot((prev) => {
                const next = !prev;
                if (next && window.innerWidth < 1680) setShowBlockSettings(false);
                return next;
              });
            }}
            className={cn(
              'h-8 flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors border cursor-pointer shrink-0',
              showAiCopilot
                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/30'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            )}
            title="Toggle Aurora AI Copilot"
          >
            <Sparkles size={13} />
            <span className="hidden sm:inline">AI</span>
          </button>

          <BuilderSaveButton onClick={() => handleSave()} hasChanges={isDirty} isSaving={isSaving} />

          {!draftMode && <StudioLifecycleToolbar lifecycle={contentLifecycle} showStatusPill={false} />}

          {!draftMode && (
            <button
              type="button"
              onClick={requestClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              title="Close (Esc)"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* 2. Canvas Sub-Header Toolbar (h-11 matching Module Studio) */}
      {activeTab !== 'settings' && (
        <div className="h-11 px-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0 z-20">
          {/* Left: Panel toggle + Channel switcher + Font */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setLeftSidebarOpen((p) => !p)}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title={leftSidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            >
              {leftSidebarOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
            </button>

            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
              {CHANNEL_OPTIONS.map((ch) => {
                const Icon = ch.icon;
                const active = contentType === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => requestChannelChange(ch.id)}
                    className={cn(
                      'flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap',
                      active
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    )}
                  >
                    <Icon size={12} />
                    <span className="hidden md:inline">{ch.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center gap-1.5 h-7 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-2 rounded-lg">
              <TypeIcon size={12} className="text-zinc-400 shrink-0" />
              <select
                value={globalFont}
                onChange={(e) => setGlobalFont(e.target.value)}
                className="bg-transparent text-xs text-zinc-700 dark:text-zinc-200 border-none focus:outline-none cursor-pointer"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f.id} value={f.id} className="bg-white dark:bg-zinc-900">
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right: Undo/Redo + Viewport + Canvas Theme + Export */}
          <div className="flex items-center gap-1.5 shrink-0">
            {activeTab === 'design' && (
              <div className="flex items-center gap-0.5 border border-zinc-200 dark:border-zinc-800 rounded-lg p-0.5 bg-zinc-50 dark:bg-zinc-950">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  title="Undo (Ctrl+Z)"
                >
                  <Undo2 size={13} />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  title="Redo (Ctrl+Y)"
                >
                  <Redo2 size={13} />
                </button>
              </div>
            )}

            {(contentType === 'email' || contentType === 'page') && (
              <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewport('desktop')}
                  className={cn(
                    'p-1 rounded-md transition-colors cursor-pointer',
                    viewport === 'desktop'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  )}
                  title="Desktop view"
                >
                  <Monitor size={13} />
                </button>
                {contentType === 'page' && (
                  <button
                    type="button"
                    onClick={() => setViewport('tablet')}
                    className={cn(
                      'p-1 rounded-md transition-colors cursor-pointer',
                      viewport === 'tablet'
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    )}
                    title="Tablet view"
                  >
                    <Tablet size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewport('mobile')}
                  className={cn(
                    'p-1 rounded-md transition-colors cursor-pointer',
                    viewport === 'mobile'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  )}
                  title="Mobile view"
                >
                  <Smartphone size={13} />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setPreviewMode((p) => (p === 'dark' ? 'light' : 'dark'))}
              className="h-7 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1 text-xs cursor-pointer"
              title="Toggle canvas background"
            >
              {previewMode === 'dark' ? (
                <Moon size={12} className="text-indigo-400" />
              ) : (
                <Sun size={12} className="text-amber-500" />
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyHtml}
              className="h-7 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1 text-xs cursor-pointer"
              title="Copy compiled HTML"
            >
              <Copy size={12} />
              <span className="hidden lg:inline">HTML</span>
            </button>

            {contentType === 'letter' && (
              <button
                type="button"
                onClick={handlePrintPdf}
                className="h-7 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1 text-xs cursor-pointer"
                title="Print or save as PDF"
              >
                <Printer size={12} />
                <span className="hidden lg:inline">PDF</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Main 3-Pane Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* SETTINGS TAB */}
        {activeTab === 'settings' ? (
          <div className="flex-1 overflow-y-auto p-6 lg:p-10">
            <div className="max-w-2xl mx-auto space-y-6">
              {/* Data & Branding */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                    <Database size={15} className="text-indigo-600 dark:text-indigo-400" />
                    <span>Data & Branding</span>
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Connect this template to an Aurora Module for dynamic merge fields and apply a Brand Kit.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                      Linked Module
                    </label>
                    <select
                      value={linkedModuleId}
                      onChange={(e) => setLinkedModuleId(e.target.value)}
                      className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
                    >
                      <option value="">Global (No specific module)</option>
                      {availableModules.map((m: any) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                      Brand Kit
                    </label>
                    <select
                      value={brandKitId}
                      onChange={(e) => setBrandKitId(e.target.value)}
                      className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
                    >
                      <option value="">Workspace Default Brand</option>
                      {availableBrandKits.map((bk: any) => (
                        <option key={bk.id} value={bk.id}>
                          {bk.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeBrandKit && (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-xs">
                    <Palette size={14} className="text-indigo-500 shrink-0" />
                    <span className="text-zinc-600 dark:text-zinc-300">
                      Active brand: <strong className="text-zinc-900 dark:text-white">{activeBrandKit.name}</strong>
                    </span>
                    {activeBrandKit.colors?.primary && (
                      <span
                        className="w-4 h-4 rounded-full border border-zinc-300 dark:border-zinc-700 ml-auto"
                        style={{ backgroundColor: activeBrandKit.colors.primary }}
                        title={activeBrandKit.colors.primary}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Channel-Specific Settings */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    {CHANNEL_OPTIONS.find((c) => c.id === contentType)?.label} Settings
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Configure delivery metadata and layout options for this template.
                  </p>
                </div>

                {contentType === 'email' && (
                  <div className="space-y-4">
                    <div>
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                        Subject Line
                      </label>
                      <input
                        type="text"
                        value={metadata.subject || ''}
                        onChange={(e) => setMetadata((prev) => ({ ...prev, subject: e.target.value }))}
                        placeholder="e.g. Welcome to {{tenant_name}}, {{first_name}}"
                        className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                        Preheader Text (Inbox preview snippet)
                      </label>
                      <input
                        type="text"
                        value={metadata.preheader || ''}
                        onChange={(e) => setMetadata((prev) => ({ ...prev, preheader: e.target.value }))}
                        placeholder="Short summary shown next to the subject line in email clients"
                        className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                          Sender Name
                        </label>
                        <input
                          type="text"
                          value={metadata.senderName || ''}
                          onChange={(e) => setMetadata((prev) => ({ ...prev, senderName: e.target.value }))}
                          placeholder="e.g. Acme Support"
                          className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                          Reply-To Address
                        </label>
                        <input
                          type="email"
                          value={metadata.replyTo || ''}
                          onChange={(e) => setMetadata((prev) => ({ ...prev, replyTo: e.target.value }))}
                          placeholder="e.g. support@company.com"
                          className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {contentType === 'letter' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                          Paper Size
                        </label>
                        <select
                          value={metadata.paperSize || 'A4'}
                          onChange={(e) => setMetadata((prev) => ({ ...prev, paperSize: e.target.value as any }))}
                          className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 cursor-pointer"
                        >
                          <option value="A4">A4 (210 × 297 mm)</option>
                          <option value="Letter">US Letter (8.5 × 11 in)</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                          Orientation
                        </label>
                        <select
                          value={metadata.orientation || 'portrait'}
                          onChange={(e) => setMetadata((prev) => ({ ...prev, orientation: e.target.value as any }))}
                          className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 cursor-pointer"
                        >
                          <option value="portrait">Portrait</option>
                          <option value="landscape">Landscape</option>
                        </select>
                      </div>
                    </div>
                    <label className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                      <span>Include Brand Letterhead Header in Preview</span>
                      <input
                        type="checkbox"
                        checked={metadata.showLetterhead !== false}
                        onChange={(e) => setMetadata((prev) => ({ ...prev, showLetterhead: e.target.checked }))}
                        className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    </label>
                  </div>
                )}

                {contentType === 'page' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                          Page URL Slug
                        </label>
                        <input
                          type="text"
                          value={metadata.slug || ''}
                          onChange={(e) => setMetadata((prev) => ({ ...prev, slug: e.target.value }))}
                          placeholder="service-announcement"
                          className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                          Content Width
                        </label>
                        <select
                          value={metadata.containerWidth || 'contained'}
                          onChange={(e) =>
                            setMetadata((prev) => ({ ...prev, containerWidth: e.target.value as any }))
                          }
                          className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 cursor-pointer"
                        >
                          <option value="contained">Contained (1200px)</option>
                          <option value="full">Full Width</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                        Page Title (SEO)
                      </label>
                      <input
                        type="text"
                        value={metadata.seoTitle || ''}
                        onChange={(e) => setMetadata((prev) => ({ ...prev, seoTitle: e.target.value }))}
                        placeholder="Title shown in browser tab"
                        className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                )}

                {contentType === 'message' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                        Delivery Channel
                      </label>
                      <select
                        value={metadata.channel || 'sms'}
                        onChange={(e) => setMetadata((prev) => ({ ...prev, channel: e.target.value as any }))}
                        className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 cursor-pointer"
                      >
                        <option value="sms">SMS Text Message</option>
                        <option value="push">Push Notification</option>
                        <option value="banner">In-App Banner</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                        Character Limit per Segment
                      </label>
                      <input
                        type="number"
                        min={60}
                        max={1600}
                        value={metadata.maxChars || 160}
                        onChange={(e) =>
                          setMetadata((prev) => ({ ...prev, maxChars: Number(e.target.value) || 160 }))
                        }
                        className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 font-mono focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* LEFT SIDEBAR (Collapsible, 300px) */}
            {leftSidebarOpen && (
              <aside className="w-[300px] border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-y-auto p-4 space-y-4 shrink-0">
                {activeTab === 'design' ? (
                  <>
                    <div className="grid grid-cols-2 p-0.5 bg-zinc-100 dark:bg-zinc-800/80 rounded-lg border border-zinc-200/70 dark:border-zinc-800 text-xs">
                      <button
                        type="button"
                        onClick={() => setLeftSidebarTab('blocks')}
                        className={cn(
                          'py-1.5 px-2.5 rounded-md font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer',
                          leftSidebarTab === 'blocks'
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                        )}
                      >
                        <Layers size={13} className="text-indigo-600 dark:text-indigo-400" />
                        <span>Blocks</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLeftSidebarTab('fields')}
                        className={cn(
                          'py-1.5 px-2.5 rounded-md font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer',
                          leftSidebarTab === 'fields'
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                        )}
                      >
                        <Database size={13} className="text-indigo-600 dark:text-indigo-400" />
                        <span>Data Fields</span>
                      </button>
                    </div>

                    {/* BLOCKS PALETTE */}
                    {leftSidebarTab === 'blocks' && (
                      <div className="space-y-3">
                        <div className="relative">
                          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                          <input
                            type="text"
                            value={blockSearchQuery}
                            onChange={(e) => setBlockSearchQuery(e.target.value)}
                            placeholder="Search blocks..."
                            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div className="space-y-1.5">
                          {filteredRegistryBlocks.map((m) => {
                            const Icon = BLOCK_TYPE_ICONS[m.type] || Layers;
                            return (
                              <button
                                key={m.type}
                                type="button"
                                onClick={() => handleInsertBlock(m.type)}
                                className="w-full flex items-center gap-2.5 p-2 bg-zinc-50/70 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 rounded-xl hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-pointer"
                              >
                                <div className="p-1.5 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-lg group-hover:bg-indigo-50 dark:group-hover:bg-indigo-500/15 text-zinc-500 dark:text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors shrink-0">
                                  <Icon className="w-3.5 h-3.5" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                    {m.label}
                                  </p>
                                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                    {m.description}
                                  </p>
                                </div>
                                <Plus
                                  size={12}
                                  className="text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 shrink-0"
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* DATA FIELDS EXPLORER */}
                    {leftSidebarTab === 'fields' && (
                      <div className="space-y-3">
                        <div className="relative">
                          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                          <input
                            type="text"
                            value={fieldSearchQuery}
                            onChange={(e) => setFieldSearchQuery(e.target.value)}
                            placeholder="Search fields..."
                            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div className="p-2.5 bg-zinc-50 dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                          <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1">
                            <Filter size={11} className="text-indigo-600 dark:text-indigo-400" />
                            <span>Display Format</span>
                          </span>
                          <select
                            value={selectedPipePreset}
                            onChange={(e) => setSelectedPipePreset(e.target.value)}
                            className="w-full h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-900 dark:text-zinc-100 cursor-pointer"
                          >
                            {PIPE_PRESETS.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-2">
                          {DATA_FIELD_GROUPS.map((group) => {
                            const Icon = group.icon;
                            const isExpanded = expandedGroups[group.id] !== false;
                            const filteredFields = group.fields.filter(
                              (f) =>
                                !fieldSearchQuery ||
                                f.label.toLowerCase().includes(fieldSearchQuery.toLowerCase()) ||
                                f.key.toLowerCase().includes(fieldSearchQuery.toLowerCase())
                            );
                            if (filteredFields.length === 0 && fieldSearchQuery) return null;

                            return (
                              <div
                                key={group.id}
                                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedGroups((prev) => ({ ...prev, [group.id]: !isExpanded }))
                                  }
                                  className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-zinc-100/70 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Icon size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                                    <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                      {group.title}
                                    </span>
                                  </div>
                                  <ChevronDown
                                    size={13}
                                    className={cn(
                                      'text-zinc-400 transition-transform shrink-0',
                                      isExpanded && 'rotate-180'
                                    )}
                                  />
                                </button>

                                {isExpanded && (
                                  <div className="p-1.5 space-y-1">
                                    {filteredFields.map((field) => {
                                      const activePipe = PIPE_PRESETS.find((p) => p.id === selectedPipePreset);
                                      const tokenPreview = `{{${field.key}${activePipe?.suffix || ''}}}`;
                                      return (
                                        <div
                                          key={field.key}
                                          className="p-2 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-2"
                                        >
                                          <div className="min-w-0 flex-1">
                                            <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                              {field.label}
                                            </p>
                                            <p className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 truncate">
                                              {tokenPreview}
                                            </p>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => copyMergeTag(field.key)}
                                            className="p-1.5 rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-600 text-zinc-600 dark:text-zinc-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                                            title={`Insert ${tokenPreview}`}
                                          >
                                            {copiedTag === field.key ? (
                                              <Check size={12} className="text-emerald-500" />
                                            ) : (
                                              <Plus size={12} />
                                            )}
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  /* PREVIEW OPTIONS & LIVE TEST DATA */
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <h3 className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Sliders size={12} className="text-indigo-600 dark:text-indigo-400" />
                        <span>Preview Options</span>
                      </h3>

                      <button
                        type="button"
                        onClick={() => setHighlightVariables((p) => !p)}
                        className={cn(
                          'w-full py-2 px-3 rounded-lg border text-xs font-medium transition-colors flex items-center justify-between cursor-pointer',
                          highlightVariables
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/40'
                            : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <Tag size={12} />
                          <span>Highlight merge fields</span>
                        </span>
                        <span className="text-[10px] font-semibold">{highlightVariables ? 'ON' : 'OFF'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEvaluateConditionLogic((p) => !p)}
                        className={cn(
                          'w-full py-2 px-3 rounded-lg border text-xs font-medium transition-colors flex items-center justify-between cursor-pointer',
                          evaluateConditionLogic
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/40'
                            : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <Zap size={12} />
                          <span>Apply visibility rules</span>
                        </span>
                        <span className="text-[10px] font-semibold">{evaluateConditionLogic ? 'ON' : 'OFF'}</span>
                      </button>
                    </div>

                    {/* Live Test Record Picker */}
                    {contentType === 'email' && !draftMode && (
                      <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                        <label className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider block">
                          Send Test Email
                        </label>
                        <input
                          type="email"
                          value={testEmailTo}
                          onChange={(e) => setTestEmailTo(e.target.value)}
                          placeholder="you@company.com"
                          className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                        />
                        <button
                          type="button"
                          onClick={handleSendTestEmail}
                          disabled={sendingTestEmail || !sourceTemplate?.id}
                          className="w-full h-8 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Mail size={12} />
                          <span>{sendingTestEmail ? 'Sending...' : 'Send Test Email'}</span>
                        </button>
                        {!sourceTemplate?.id && (
                          <p className="text-[11px] text-zinc-400">Save template first to send a test.</p>
                        )}
                      </div>
                    )}

                    {/* Live Test Record Picker */}
                    {linkedModuleId && !draftMode && (
                      <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                        <label className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider block">
                          Test with Live Record
                        </label>
                        <select
                          value={selectedTestRecordId}
                          onChange={(e) => setSelectedTestRecordId(e.target.value)}
                          disabled={loadingLiveRecords}
                          className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-900 dark:text-zinc-100 cursor-pointer"
                        >
                          <option value="">Use sample test data</option>
                          {liveRecords.map((rec: any) => {
                            const label =
                              rec.data?.name || rec.data?.title || rec.data?.email || rec.id;
                            return (
                              <option key={rec.id} value={rec.id}>
                                {String(label).slice(0, 42)}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}

                    {/* Sample Test Data */}
                    <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1">
                          <Variable size={12} className="text-indigo-600 dark:text-indigo-400" />
                          <span>Test Data</span>
                        </h4>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTestRecordId('');
                            setSampleData(buildDefaultSampleData());
                          }}
                          className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw size={10} />
                          <span>Reset</span>
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 block mb-1">
                            Recipient Name
                          </label>
                          <input
                            type="text"
                            value={sampleData.recipient_name || ''}
                            onChange={(e) =>
                              setSampleData((prev) => ({
                                ...prev,
                                recipient_name: e.target.value,
                                first_name: e.target.value.split(' ')[0] || e.target.value,
                                name: e.target.value,
                              }))
                            }
                            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 block mb-1">
                            Account Tier
                          </label>
                          <select
                            value={sampleData['account.tier'] || 'Enterprise'}
                            onChange={(e) =>
                              setSampleData((prev) => ({ ...prev, 'account.tier': e.target.value }))
                            }
                            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-900 dark:text-zinc-100 cursor-pointer"
                          >
                            <option value="Enterprise">Enterprise</option>
                            <option value="Growth">Growth</option>
                            <option value="Starter">Starter</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 block mb-1">
                            Deal Amount ($)
                          </label>
                          <input
                            type="text"
                            value={sampleData['deal.amount'] || ''}
                            onChange={(e) =>
                              setSampleData((prev) => ({ ...prev, 'deal.amount': e.target.value }))
                            }
                            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </aside>
            )}

            {/* CENTER CANVAS */}
            <main
              className={cn(
                'flex-1 overflow-y-auto p-6 lg:p-8 flex flex-col items-center transition-colors duration-200 [background-size:24px_24px]',
                previewMode === 'dark'
                  ? 'bg-zinc-950 bg-[radial-gradient(#27272a_1px,transparent_1px)]'
                  : 'bg-zinc-100/70 bg-[radial-gradient(#d4d4d8_1px,transparent_1px)]'
              )}
            >
              {/* A. EMAIL CANVAS */}
              {contentType === 'email' && (
                <StudioDeviceFrame
                  viewport={viewport}
                  mode={activeTab === 'preview' ? 'preview' : 'canvas'}
                  desktopClassName="max-w-2xl"
                  className="space-y-3 py-2"
                >
                  <div className="w-full flex flex-col">
                    <div
                      className={cn(
                        'w-full rounded-t-2xl p-4 text-xs space-y-2 border transition-colors',
                        previewMode === 'dark'
                          ? 'bg-zinc-900 border-zinc-800 text-zinc-300'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-zinc-500 w-14 shrink-0">Subject:</span>
                        {activeTab === 'design' ? (
                          <input
                            type="text"
                            value={metadata.subject || ''}
                            onChange={(e) => setMetadata((prev) => ({ ...prev, subject: e.target.value }))}
                            placeholder="Enter email subject line..."
                            className={cn(
                              'flex-1 bg-transparent border-none focus:outline-none font-semibold text-xs',
                              previewMode === 'dark' ? 'text-white' : 'text-zinc-900'
                            )}
                          />
                        ) : (
                          <span
                            className={cn(
                              'font-semibold truncate',
                              previewMode === 'dark' ? 'text-white' : 'text-zinc-900'
                            )}
                          >
                            {evaluateMergePipes(
                              metadata.subject || '(No subject set)',
                              effectivePreviewData,
                              highlightVariables
                            )}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                        <span className="font-medium w-14 shrink-0">From:</span>
                        <span className="truncate">
                          {metadata.senderName || tenant?.name || 'Workspace'}
                          {metadata.replyTo ? ` <${metadata.replyTo}>` : ''}
                        </span>
                      </div>
                    </div>

                    <div
                      style={{ fontFamily: getFontFamilyCSS(globalFont) }}
                      className={cn(
                        'w-full shadow-lg rounded-b-2xl min-h-[500px] border border-t-0 p-6 transition-colors',
                        previewMode === 'dark'
                          ? 'bg-zinc-950 text-zinc-100 border-zinc-800'
                          : 'bg-white text-zinc-900 border-zinc-200'
                      )}
                    >
                      {activeTab === 'design' ? (
                        <BlockCanvas
                          blocks={blocks}
                          selectedBlockId={selectedBlockId}
                          contentType={contentType}
                          isDarkCanvas={previewMode === 'dark'}
                          globalFont={globalFont}
                          brandLogoUrl={activeBrandKit?.assets?.logoLight}
                          onSelectBlock={setSelectedBlockId}
                          onUpdateBlockData={handleUpdateBlockData}
                          onUpdateBlockStyles={handleUpdateBlockStyles}
                          onReorderBlocks={setBlocks}
                          onInsertBlock={handleInsertBlock}
                          onDuplicateBlock={handleDuplicateBlock}
                          onDeleteBlock={handleDeleteBlock}
                          onOpenSettings={handleOpenSettings}
                          onInsertTag={handleInsertTag}
                        />
                      ) : (
                        <div
                          className={cn(
                            'prose max-w-none',
                            previewMode === 'dark' ? 'prose-invert prose-indigo text-zinc-200' : 'prose-slate'
                          )}
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(compiledPreviewHTML) }}
                        />
                      )}
                    </div>
                  </div>
                </StudioDeviceFrame>
              )}

              {/* B. LETTER / PDF CANVAS */}
              {contentType === 'letter' && (
                <div className="w-full flex justify-center py-2">
                  <div
                    style={{ fontFamily: getFontFamilyCSS(globalFont) }}
                    className={cn(
                      'transition-all duration-200 w-full flex flex-col justify-between rounded-md px-12 py-10',
                      metadata.orientation === 'landscape'
                        ? 'max-w-5xl min-h-[760px]'
                        : 'max-w-[794px] min-h-[1060px]',
                      previewMode === 'dark'
                        ? 'bg-zinc-900 text-zinc-100 border border-zinc-800 shadow-2xl'
                        : 'bg-white text-zinc-900 border border-zinc-200 shadow-xl'
                    )}
                  >
                    {activeTab === 'design' ? (
                      <BlockCanvas
                        blocks={blocks}
                        selectedBlockId={selectedBlockId}
                        contentType={contentType}
                        isDarkCanvas={previewMode === 'dark'}
                        globalFont={globalFont}
                        brandLogoUrl={activeBrandKit?.assets?.logoLight}
                        onSelectBlock={setSelectedBlockId}
                        onUpdateBlockData={handleUpdateBlockData}
                        onUpdateBlockStyles={handleUpdateBlockStyles}
                        onReorderBlocks={setBlocks}
                        onInsertBlock={handleInsertBlock}
                        onDuplicateBlock={handleDuplicateBlock}
                        onDeleteBlock={handleDeleteBlock}
                        onOpenSettings={handleOpenSettings}
                        onInsertTag={handleInsertTag}
                      />
                    ) : (
                      <div className="flex-1 flex flex-col justify-between">
                        {metadata.showLetterhead !== false && (
                          <div
                            className={cn(
                              'pb-6 mb-8 border-b-2 flex items-start justify-between',
                              previewMode === 'dark' ? 'border-zinc-800' : 'border-indigo-600/30'
                            )}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold text-base overflow-hidden"
                                style={
                                  activeBrandKit?.colors?.primary
                                    ? { backgroundColor: activeBrandKit.colors.primary }
                                    : undefined
                                }
                              >
                                {activeBrandKit?.assets?.logoLight ? (
                                  <img
                                    src={activeBrandKit.assets.logoLight}
                                    alt="Logo"
                                    className="w-full h-full object-contain p-1"
                                  />
                                ) : (
                                  (activeBrandKit?.name || tenant?.name || 'A').charAt(0)
                                )}
                              </div>
                              <div>
                                <h2
                                  className={cn(
                                    'font-bold text-base',
                                    previewMode === 'dark' ? 'text-white' : 'text-zinc-900'
                                  )}
                                >
                                  {activeBrandKit?.name || tenant?.name || effectivePreviewData.tenant_name}
                                </h2>
                                <p className="text-xs text-zinc-500">Official Document</p>
                              </div>
                            </div>
                            <div className="text-right text-xs text-zinc-500 space-y-0.5">
                              <p>Date: {effectivePreviewData.today_date}</p>
                              <p>Ref: {effectivePreviewData.record_id}</p>
                            </div>
                          </div>
                        )}

                        <div
                          className={cn(
                            'prose max-w-none flex-1 leading-relaxed',
                            previewMode === 'dark'
                              ? 'prose-invert prose-indigo text-zinc-200'
                              : 'prose-slate text-zinc-800'
                          )}
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(compiledPreviewHTML) }}
                        />

                        <div
                          className={cn(
                            'mt-14 pt-4 border-t flex items-center justify-between text-[11px]',
                            previewMode === 'dark'
                              ? 'border-zinc-800 text-zinc-500'
                              : 'border-zinc-200 text-zinc-400'
                          )}
                        >
                          <span>
                            {activeBrandKit?.styling?.documentFooterText ||
                              `${activeBrandKit?.name || tenant?.name || 'Workspace'} · Confidential`}
                          </span>
                          <span>{metadata.paperSize || 'A4'}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* C. PORTAL PAGE CANVAS */}
              {contentType === 'page' && (
                <StudioDeviceFrame
                  viewport={viewport}
                  mode={activeTab === 'preview' ? 'preview' : 'canvas'}
                  desktopClassName="max-w-5xl"
                  className="space-y-3 py-2"
                >
                  <div
                    style={{ fontFamily: getFontFamilyCSS(globalFont) }}
                    className={cn(
                      'w-full shadow-lg rounded-2xl overflow-hidden border',
                      previewMode === 'dark' ? 'bg-zinc-950 border-zinc-800' : 'bg-white border-zinc-200'
                    )}
                  >
                    <div
                      className={cn(
                        'px-4 py-2 border-b flex items-center gap-2 text-xs',
                        previewMode === 'dark' ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                      )}
                    >
                      <Globe size={12} className="text-indigo-500 shrink-0" />
                      <span className="font-mono text-[11px] text-zinc-500 truncate">
                        /pages/{metadata.slug || 'untitled-page'}
                      </span>
                    </div>
                    <div className="p-8 min-h-[500px]">
                      {activeTab === 'design' ? (
                        <BlockCanvas
                          blocks={blocks}
                          selectedBlockId={selectedBlockId}
                          contentType={contentType}
                          isDarkCanvas={previewMode === 'dark'}
                          globalFont={globalFont}
                          brandLogoUrl={activeBrandKit?.assets?.logoLight}
                          onSelectBlock={setSelectedBlockId}
                          onUpdateBlockData={handleUpdateBlockData}
                          onUpdateBlockStyles={handleUpdateBlockStyles}
                          onReorderBlocks={setBlocks}
                          onInsertBlock={handleInsertBlock}
                          onDuplicateBlock={handleDuplicateBlock}
                          onDeleteBlock={handleDeleteBlock}
                          onOpenSettings={handleOpenSettings}
                          onInsertTag={handleInsertTag}
                        />
                      ) : (
                        <div
                          className={cn(
                            'prose max-w-none',
                            previewMode === 'dark' ? 'prose-invert prose-indigo text-zinc-200' : 'prose-slate'
                          )}
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(compiledPreviewHTML) }}
                        />
                      )}
                    </div>
                  </div>
                </StudioDeviceFrame>
              )}

              {/* D. SMS / MESSAGE CANVAS */}
              {contentType === 'message' && (
                <div className="max-w-sm w-full flex flex-col items-center py-4 space-y-3">
                  <div className="flex items-center justify-between w-full text-xs text-zinc-500 px-1">
                    <span className="uppercase tracking-wider text-[10px] font-semibold">
                      {metadata.channel === 'push'
                        ? 'Push Notification'
                        : metadata.channel === 'banner'
                          ? 'In-App Banner'
                          : 'SMS Message'}
                    </span>
                    <span
                      className={cn(
                        'font-mono text-[11px]',
                        smsCharCount > (metadata.maxChars || 160) ? 'text-amber-600 font-semibold' : ''
                      )}
                    >
                      {smsCharCount}/{metadata.maxChars || 160} chars · {smsSegments} seg
                    </span>
                  </div>

                  <div
                    className={cn(
                      'w-full border rounded-3xl p-5 shadow-lg space-y-4',
                      previewMode === 'dark' ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'
                    )}
                  >
                    <div className="bg-indigo-600 text-white p-3.5 rounded-2xl rounded-tr-none text-xs leading-relaxed break-words">
                      {compiledPreviewHTML.replace(/<[^>]*>?/gm, '').trim() || 'Type your message below...'}
                    </div>

                    {activeTab === 'design' && (
                      <BlockCanvas
                        blocks={blocks}
                        selectedBlockId={selectedBlockId}
                        contentType={contentType}
                        isDarkCanvas={previewMode === 'dark'}
                        globalFont={globalFont}
                        brandLogoUrl={activeBrandKit?.assets?.logoLight}
                        onSelectBlock={setSelectedBlockId}
                        onUpdateBlockData={handleUpdateBlockData}
                        onUpdateBlockStyles={handleUpdateBlockStyles}
                        onReorderBlocks={setBlocks}
                        onInsertBlock={handleInsertBlock}
                        onDuplicateBlock={handleDuplicateBlock}
                        onDeleteBlock={handleDeleteBlock}
                        onOpenSettings={handleOpenSettings}
                        onInsertTag={handleInsertTag}
                      />
                    )}
                  </div>
                </div>
              )}
            </main>
          </>
        )}

        {/* RIGHT INSPECTOR: Block Properties Drawer */}
        {showBlockSettings && selectedBlock && activeTab === 'design' && (
          <BlockSettingsDrawer
            block={selectedBlock}
            onClose={() => setShowBlockSettings(false)}
            onUpdateStyles={(newStyles) => handleUpdateBlockStyles(selectedBlock.id, newStyles)}
            onUpdateConditions={(newConditions) => handleUpdateBlockConditions(selectedBlock.id, newConditions)}
          />
        )}

        {/* UNIFIED STUDIO AI COPILOT DRAWER (Single AI Engine) */}
        <StudioAICopilotDrawer
          isOpen={showAiCopilot}
          onClose={() => setShowAiCopilot(false)}
          entityContext={{
            domain: 'content',
            id: sourceTemplate?.id || 'new',
            title: name || 'Untitled Template',
            status: status === 'published' ? 'Published' : 'Draft',
            activeTab,
            keyAttributes: {
              contentType,
              moduleId: linkedModuleId || 'global',
              brandKitId: brandKitId || 'default',
              blockCount: blocks.length,
              subject: metadata.subject || undefined,
            },
          }}
        />
      </div>

      {/* Confirm Channel Switch Modal */}
      {pendingChannelSwitch && (
        <div className="fixed inset-0 z-[10050] bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Switch template channel?</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Switching to <strong>{CHANNEL_OPTIONS.find((c) => c.id === pendingChannelSwitch)?.label}</strong>{' '}
              will replace the current canvas blocks with the starter layout for that channel.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingChannelSwitch(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextType = pendingChannelSwitch;
                  setPendingChannelSwitch(null);
                  setContentType(nextType);
                  setBlocks(createDefaultBlocksForType(nextType, activeBrandKit?.name || '{{tenant_name}}'));
                  setSelectedBlockId(null);
                  setShowBlockSettings(false);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                Switch & Reset Blocks
              </button>
            </div>
          </div>
        </div>
      )}

      {showUnsavedConfirm && (
        <UnsavedChangesModal
          isOpen={showUnsavedConfirm}
          entityName="template"
          isSaving={isSaving}
          onSaveAndExit={async () => {
            await handleSave();
            setIsDirty(false);
            setShowUnsavedConfirm(false);
            triggerExit(() => onCancel?.());
          }}
          onDiscardAndExit={() => {
            setIsDirty(false);
            setShowUnsavedConfirm(false);
            triggerExit(() => onCancel?.());
          }}
          onCancel={() => setShowUnsavedConfirm(false)}
        />
      )}

      <StudioArtifactDetailsModal
        isOpen={detailsModalMode !== null || detailsGuard.isGuardOpen}
        mode={detailsModalMode === 'create' && !detailsGuard.isGuardOpen ? 'create' : 'edit'}
        artifactType="Content"
        icon={FileText}
        name={name}
        description={description}
        promptMessage={detailsGuard.isGuardOpen ? detailsGuard.guardPromptMessage : null}
        onConfirm={(vals) => {
          const wasGuard = detailsGuard.isGuardOpen;
          setDetailsModalMode(null);
          setName(vals.name);
          setDescription(vals.description);
          setIsDirty(true);
          if (wasGuard) detailsGuard.handleGuardConfirm(vals);
        }}
        onCancel={() => {
          if (detailsGuard.isGuardOpen) {
            detailsGuard.handleGuardClose();
            return;
          }
          const wasCreate = detailsModalMode === 'create';
          setDetailsModalMode(null);
          if (wasCreate && !draftMode) triggerExit(() => onCancel?.());
        }}
      />
    </div>
  );

  if (draftMode) {
    return editorBody;
  }

  return (
    <BuilderOverlayShell
      isOpen={isVisible}
      onBackdropClick={requestClose}
      onEscape={showUnsavedConfirm ? undefined : requestClose}
      onExitComplete={handleExitComplete}
      loaderLabel="Loading Content Studio..."
      loaderIcon={FileText}
    >
      {editorBody}
    </BuilderOverlayShell>
  );
};
