import React, { useState, useEffect } from 'react';
import {
  useNavigate } from 'react-router-dom';
import { cn } from '../../../lib/utils';
import {
  Tags,
  Shapes,
  Database,
  Plus,
  Trash2,
  Edit3,
  Info,
  Users,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Clock,
  Play,
  ExternalLink,
  Briefcase,
  Building2,
  Layers,
  ArrowRight,
  Repeat,
  Activity,
  Loader2,
} from 'lucide-react';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { API_BASE_URL } from '../../../config';
import { Modal } from '../../../components/UI/TabsAndModal';
import { Input, Select, Badge } from '../../../components/UI/Primitives';
import {
  SettingsSubNavLayout,
  SettingsSubNavItem,
} from '../../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../../../components/Settings/ConfigurePrimitives';
import { toast } from 'sonner';
import { PageLoader } from '../../../components/UI/PageLoader';

const CLASSIFICATION_COLOR_MAP: Record<string, string> = {
  emerald: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
  indigo: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
  purple: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
  rose: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
  sky: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30',
  blue: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
  zinc: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-500/30',
  cyan: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30',
};

interface Taxonomy {
  id: string;
  category: string;
  name: string;
  slug: string;
  description?: string;
  usage: number;
}

export interface DirectoryCustomFieldDef {
  id: string;
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'boolean' | 'url' | 'currency';
  scope: 'ALL' | 'PERSON' | 'ORGANIZATION';
  required?: boolean;
  placeholder?: string;
  options?: string[];
}

export const PeopleOrgSettings = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'lists' | 'fields' | 'governance'>('lists');
  const [taxonomies, setTaxonomies] = useState<Taxonomy[]>([]);
  const [loading, setLoading] = useState(true);
  const { tenant } = usePlatform();
  const { session } = useAuth();

  // Taxonomy modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Taxonomy | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: '',
  });

  // Directory Config state (Custom Fields, Classifications, Governance - backed by Global Lists)
  const [dirConfig, setDirConfig] = useState<{
    customFields: DirectoryCustomFieldDef[];
    classifications: string[];
    classificationsListId?: string;
    industriesListId?: string;
    legalStructuresListId?: string;
    relationshipTypesListId?: string;
    statusesListId?: string;
    classificationDetails?: { id: string; code: string; label: string; color: string; description?: string }[];
    industries?: { id: string; code: string; label: string; sector?: string }[];
    legalStructures?: { id: string; code: string; label: string; description?: string }[];
    statuses?: { id: string; code: string; label: string; color?: string; description?: string; requireReason?: boolean }[];
    relationshipTypes?: {
      id: string;
      code: string;
      label: string;
      inverseLabel?: string;
      sourceType?: string;
      targetType?: string;
      category?: string;
      color?: string;
      description?: string;
    }[];
    requireDeduplicationCheck: boolean;
    autoCreatePrimaryOrgRelationship: boolean;
    dedupeSchedule?: {
      enabled: boolean;
      frequency: 'OFF' | 'HOURLY' | 'EVERY_6_HOURS' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
      time?: string;
      autoMergeExact: boolean;
      sensitivity: 'STRICT' | 'BALANCED' | 'AGGRESSIVE';
      lastRunAt?: string;
      nextRunAt?: string;
      lastRunStats?: {
        clustersFound: number;
        partiesScanned: number;
        autoMergedCount: number;
        timestamp: string;
        durationMs: number;
      };
    };
  }>({
    customFields: [],
    classifications: [
      'CLIENT',
      'SUPPLIER',
      'PARTNER',
      'PROSPECT',
      'INVESTOR',
      'COMPETITOR',
      'REGULATOR',
      'CONTRACTOR',
      'SUBSIDIARY',
      'ADVISOR',
      'VIP',
    ],
    classificationDetails: [],
    industries: [],
    legalStructures: [],
    relationshipTypes: [],
    statuses: [],
    requireDeduplicationCheck: true,
    autoCreatePrimaryOrgRelationship: true,
    dedupeSchedule: {
      enabled: true,
      frequency: 'DAILY',
      time: '02:00',
      autoMergeExact: false,
      sensitivity: 'BALANCED',
    },
  });
  const [runningDedupeProcedure, setRunningDedupeProcedure] = useState(false);
  const [isFieldModalOpen, setIsFieldModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<DirectoryCustomFieldDef | null>(null);
  const [fieldForm, setFieldForm] = useState({
    label: '',
    key: '',
    type: 'text' as DirectoryCustomFieldDef['type'],
    scope: 'ALL' as DirectoryCustomFieldDef['scope'],
    required: false,
    placeholder: '',
    optionsText: '',
  });
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    if (!tenant?.id || !token) return;
    fetchTaxonomies();
    fetchDirConfig();
  }, [activeTab, tenant?.id, session?.access_token]);

  const getHeaders = () => {
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-tenant-id': tenant?.id || '',
    };
  };

  const fetchDirConfig = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/people-organisations/config`, {
        headers: getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setDirConfig((prev) => ({
          ...prev,
          ...data,
          customFields: Array.isArray(data.customFields) ? data.customFields : [],
          classifications: Array.isArray(data.classifications)
            ? data.classifications
            : prev.classifications,
        }));
      }
    } catch (err) {
      console.error('Failed to fetch directory config:', err);
    }
  };

  const saveDirConfig = async (nextConfig: typeof dirConfig, successMsg = 'Directory settings saved') => {
    try {
      setSavingConfig(true);
      const res = await fetch(`${API_BASE_URL}/api/people-organisations/config`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(nextConfig),
      });
      if (!res.ok) throw new Error('Failed to save directory config');
      const saved = await res.json();
      setDirConfig((prev) => ({ ...prev, ...saved }));
      window.dispatchEvent(new CustomEvent('aurora:directory-updated'));
      toast.success(successMsg);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save directory configuration');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRunDedupeProcedure = async () => {
    setRunningDedupeProcedure(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/people-organisations/dedupe-schedule/run`, {
        method: 'POST',
        headers: getHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run procedure');
      toast.success(
        `Dedupe procedure completed! Scanned ${data.partiesScanned} records, auto-merged ${data.autoMergedCount || 0}, ${data.clustersFound} clusters remaining.`
      );
      fetchDirConfig();
      window.dispatchEvent(new CustomEvent('aurora:directory-updated'));
    } catch (err: any) {
      toast.error(err.message || 'Procedure run failed');
    } finally {
      setRunningDedupeProcedure(false);
    }
  };

  const fetchTaxonomies = async () => {
    try {
      setLoading(true);
      const category =
        activeTab === 'lists'
          ? 'ORG_TYPE'
          : null;
      if (!category) {
        setTaxonomies([]);
        setLoading(false);
        return;
      }

      const res = await fetch(`${API_BASE_URL}/api/taxonomies?category=${category}`, {
        headers: getHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        setTaxonomies(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to fetch taxonomies:', err);
      toast.error('Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (item?: Taxonomy) => {
    if (item) {
      setEditingItem(item);
      setFormData({
        name: item.name,
        slug: item.slug,
        description: item.description || '',
      });
    } else {
      setEditingItem(null);
      setFormData({
        name: '',
        slug: '',
        description: '',
      });
    }
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const category = 'ORG_TYPE';
      const method = editingItem ? 'PUT' : 'POST';
      const url = editingItem
        ? `${API_BASE_URL}/api/taxonomies/${editingItem.id}`
        : `${API_BASE_URL}/api/taxonomies`;

      const res = await fetch(url, {
        method,
        headers: getHeaders(),
        body: JSON.stringify({
          ...formData,
          category,
          slug: formData.slug.toUpperCase().replace(/\s+/g, '_'),
        }),
      });

      if (res.ok) {
        toast.success(`Taxonomy ${editingItem ? 'updated' : 'created'} successfully`);
        setIsModalOpen(false);
        fetchTaxonomies();
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to save');
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this? This action cannot be undone.')) return;

    try {
      const res = await fetch(`${API_BASE_URL}/api/taxonomies/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });

      if (res.ok) {
        toast.success('Deleted successfully');
        fetchTaxonomies();
      } else {
        throw new Error('Failed to delete');
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  // Custom field handlers
  const handleOpenFieldModal = (field?: DirectoryCustomFieldDef) => {
    if (field) {
      setEditingField(field);
      setFieldForm({
        label: field.label,
        key: field.key,
        type: field.type,
        scope: field.scope || 'ALL',
        required: Boolean(field.required),
        placeholder: field.placeholder || '',
        optionsText: Array.isArray(field.options) ? field.options.join(', ') : '',
      });
    } else {
      setEditingField(null);
      setFieldForm({
        label: '',
        key: '',
        type: 'text',
        scope: 'ALL',
        required: false,
        placeholder: '',
        optionsText: '',
      });
    }
    setIsFieldModalOpen(true);
  };

  const handleSaveCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldForm.label.trim()) {
      toast.error('Field label is required');
      return;
    }
    const cleanKey = (
      fieldForm.key.trim() ||
      fieldForm.label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
    );

    const newField: DirectoryCustomFieldDef = {
      id: editingField?.id || `cf_${Date.now()}`,
      key: cleanKey,
      label: fieldForm.label.trim(),
      type: fieldForm.type,
      scope: fieldForm.scope,
      required: fieldForm.required,
      placeholder: fieldForm.placeholder.trim() || undefined,
      options:
        fieldForm.type === 'select'
          ? fieldForm.optionsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
    };

    const nextFields = editingField
      ? dirConfig.customFields.map((f) => (f.id === editingField.id ? newField : f))
      : [...dirConfig.customFields, newField];

    const nextConfig = {
      ...dirConfig,
      customFields: nextFields,
    };
    await saveDirConfig(
      nextConfig,
      editingField ? 'Custom field updated' : 'Custom field added to Directory'
    );
    setIsFieldModalOpen(false);
  };

  const handleDeleteCustomField = async (fieldId: string) => {
    const nextConfig = {
      ...dirConfig,
      customFields: dirConfig.customFields.filter((f) => f.id !== fieldId),
    };
    await saveDirConfig(nextConfig, 'Custom field removed');
  };

  const subNavItems: SettingsSubNavItem[] = [
    {
      id: 'lists',
      label: 'Lists',
      icon: Layers,
      description: 'Directory classifications, industries, legal structures & relationship types',
    },
    {
      id: 'fields',
      label: 'Custom Fields',
      icon: Database,
      description: 'Custom entity metadata attributes & schemas',
    },
    {
      id: 'governance',
      label: 'Governance & Deduplication',
      icon: ShieldCheck,
      description: 'Conflict guardrails, dedupe scans & schedules',
    },
  ];

  return (
    <SettingsSubNavLayout
      title="Directory Configuration"
      description="Manage legal entity taxonomies, relationship graphs, custom metadata fields, and deduplication rules."
      icon={Users}
      items={subNavItems}
      activeId={activeTab}
      onTabChange={(id) => setActiveTab(id as any)}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/workspace/apps/directory')}
            className={CONFIGURE_SECONDARY_BTN}
          >
            <Users size={14} className="text-indigo-600 dark:text-indigo-400" />
            <span>Open Directory</span>
            <ExternalLink size={12} className="text-zinc-400 dark:text-zinc-500" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/workspace/settings/platform-modules/global-lists')}
            className={CONFIGURE_SECONDARY_BTN}
          >
            <Layers size={14} className="text-indigo-600 dark:text-indigo-400" />
            <span>Global Lists Studio</span>
            <ExternalLink size={12} className="text-zinc-400 dark:text-zinc-500" />
          </button>
        </div>
      }
    >
      <div className="w-full space-y-5 animate-in fade-in duration-150">
        {activeTab === 'lists' && (
          <div className="space-y-5 animate-in fade-in duration-150">
            {/* Global Lists Master Data Banner */}
            <div className="bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/25 rounded-xl p-4 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-500/20 border border-indigo-200/80 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Layers size={16} />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Unified master data engine: Global Lists
                  </h4>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    Directory statuses, classifications, industries, legal structures, and relationship types are centrally backed by Aurora's database-backed Global Lists. Manage custom codes, color pills, import/export, directional flow, and effective dates in one place.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/workspace/settings/platform-modules/global-lists')}
                className={cn(CONFIGURE_SECONDARY_BTN, 'shrink-0')}
              >
                <span>Global Lists Studio</span>
                <ExternalLink size={12} className="text-indigo-600 dark:text-indigo-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Directory Statuses Card */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={<Activity size={16} />}
                tone="emerald"
                title="Directory statuses"
                description="Configurable lifecycle statuses for People & Organisations. Every status change is logged in the entity's status history."
                actions={
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/workspace/settings/platform-modules/global-lists?list=${encodeURIComponent(
                          dirConfig.statusesListId || 'Directory Statuses'
                        )}`
                      )
                    }
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <span>Manage in Global Lists</span>
                    <ExternalLink size={12} className="text-zinc-400 dark:text-zinc-500" />
                  </button>
                }
              />

              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {(dirConfig.statuses && dirConfig.statuses.length > 0
                  ? dirConfig.statuses
                  : [
                      { code: 'VERIFIED', label: 'Verified', color: 'emerald' },
                      { code: 'ACTIVE', label: 'Active', color: 'sky' },
                      { code: 'PENDING_REVIEW', label: 'Pending Review', color: 'amber' },
                      { code: 'UNVERIFIED', label: 'Unverified', color: 'zinc' },
                      { code: 'FLAGGED', label: 'Flagged', color: 'rose', requireReason: true },
                      { code: 'INACTIVE', label: 'Inactive', color: 'zinc' },
                      { code: 'ARCHIVED', label: 'Archived', color: 'zinc' },
                      { code: 'DRAFT', label: 'Draft', color: 'indigo' },
                    ]
                ).map((st: any) => (
                  <span
                    key={st.code || st.label}
                    title={st.description || undefined}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 text-xs font-medium border border-zinc-200/80 dark:border-zinc-700/60"
                  >
                    <span>{st.label || st.code}</span>
                    {st.requireReason && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/25">
                        Reason
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* Directory Classifications Card */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={<Tags size={16} />}
                tone="indigo"
                title="Directory classifications"
                description="Multi-select relationship badges for directory segmentation, filtering, and access rules."
                actions={
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/workspace/settings/platform-modules/global-lists?list=${encodeURIComponent(
                          dirConfig.classificationsListId || 'Directory Classifications'
                        )}`
                      )
                    }
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <span>Manage in Global Lists</span>
                    <ExternalLink size={12} className="text-zinc-400 dark:text-zinc-500" />
                  </button>
                }
              />

              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {(dirConfig.classificationDetails && dirConfig.classificationDetails.length > 0
                  ? dirConfig.classificationDetails
                  : (dirConfig.classifications && dirConfig.classifications.length > 0
                      ? dirConfig.classifications.map((c) => ({ code: c, label: c }))
                      : [
                          { code: 'CLIENT', label: 'Client' },
                          { code: 'SUPPLIER', label: 'Supplier' },
                          { code: 'PARTNER', label: 'Partner' },
                          { code: 'PROSPECT', label: 'Prospect' },
                          { code: 'INVESTOR', label: 'Investor' },
                          { code: 'COMPETITOR', label: 'Competitor' },
                          { code: 'REGULATOR', label: 'Regulator' },
                          { code: 'CONTRACTOR', label: 'Contractor' },
                          { code: 'SUBSIDIARY', label: 'Subsidiary' },
                          { code: 'ADVISOR', label: 'Advisor' },
                          { code: 'VIP', label: 'VIP' },
                        ]
                    )
                ).map((tag: any) => (
                  <span
                    key={tag.code || tag.label}
                    className="px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 text-xs font-medium border border-zinc-200/80 dark:border-zinc-700/60"
                  >
                    {tag.label || tag.code}
                  </span>
                ))}
              </div>
            </div>

            {/* Industry Sectors Card */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={<Briefcase size={16} />}
                tone="blue"
                title="Directory industries"
                description="Standardized industry vertical taxonomies populated in organization profiles."
                actions={
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/workspace/settings/platform-modules/global-lists?list=${encodeURIComponent(
                          dirConfig.industriesListId || 'Directory Industries'
                        )}`
                      )
                    }
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <span>Manage in Global Lists</span>
                    <ExternalLink size={12} className="text-zinc-400 dark:text-zinc-500" />
                  </button>
                }
              />

              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {(dirConfig.industries && dirConfig.industries.length > 0
                  ? dirConfig.industries
                  : [
                      { code: 'TECH', label: 'Technology & Software' },
                      { code: 'FIN_SERVICES', label: 'Financial Services & Banking' },
                      { code: 'HEALTHCARE', label: 'Healthcare & Life Sciences' },
                      { code: 'MANUFACTURING', label: 'Manufacturing & Engineering' },
                      { code: 'RETAIL', label: 'Retail & Consumer Goods' },
                      { code: 'PROF_SERVICES', label: 'Professional Services & Consulting' },
                      { code: 'CONSTRUCTION', label: 'Construction & Real Estate' },
                      { code: 'ENERGY', label: 'Energy, Oil & Gas' },
                    ]
                ).map((ind: any) => (
                  <span
                    key={ind.code || ind.label}
                    className="px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 text-xs font-medium border border-zinc-200/80 dark:border-zinc-700/60"
                  >
                    {ind.label || ind.code}
                  </span>
                ))}
              </div>
            </div>

            {/* Legal Organisation Structures Card */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={<Building2 size={16} />}
                tone="violet"
                title="Legal organisation structures"
                description="Recognized company structures, trusts, partnerships, and legal registration entities."
                actions={
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/workspace/settings/platform-modules/global-lists?list=${encodeURIComponent(
                          dirConfig.legalStructuresListId || 'Directory Legal Structures'
                        )}`
                      )
                    }
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <span>Manage in Global Lists</span>
                    <ExternalLink size={12} className="text-zinc-400 dark:text-zinc-500" />
                  </button>
                }
              />

              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {(dirConfig.legalStructures && dirConfig.legalStructures.length > 0
                  ? dirConfig.legalStructures
                  : [
                      { code: 'COMPANY', label: 'Company' },
                      { code: 'PTY_LTD', label: 'Private Limited (Pty Ltd)' },
                      { code: 'PUBLIC_LISTED', label: 'Public Listed' },
                      { code: 'TRUST', label: 'Trust' },
                      { code: 'PARTNERSHIP', label: 'Partnership' },
                      { code: 'SOLE_TRADER', label: 'Sole Trader' },
                      { code: 'NON_PROFIT', label: 'Non-Profit / Charity' },
                      { code: 'GOVERNMENT', label: 'Government Agency' },
                      { code: 'LLC', label: 'Limited Liability Company (LLC)' },
                    ]
                ).map((ls: any) => (
                  <span
                    key={ls.code || ls.label}
                    className="px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 text-xs font-medium border border-zinc-200/80 dark:border-zinc-700/60"
                  >
                    {ls.label || ls.code}
                  </span>
                ))}
              </div>
            </div>

            {/* Directory Relationship Types Card */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4 xl:col-span-2')}>
              <ConfigureCardHeader
                icon={<Shapes size={16} />}
                tone="amber"
                title="Directory relationship types"
                description="Standardized relationship rules and graph connection types between people and organisations."
                actions={
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/workspace/settings/platform-modules/global-lists?list=${encodeURIComponent(
                          dirConfig.relationshipTypesListId || 'Directory Relationship Types'
                        )}`
                      )
                    }
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <span>Manage in Global Lists</span>
                    <ExternalLink size={12} className="text-zinc-400 dark:text-zinc-500" />
                  </button>
                }
              />

              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {(dirConfig.relationshipTypes && dirConfig.relationshipTypes.length > 0
                  ? dirConfig.relationshipTypes
                  : [
                      { code: 'EMPLOYEE', label: 'Employee', inverseLabel: 'Employer' },
                      { code: 'DIRECTOR', label: 'Director / Executive', inverseLabel: 'Directorship' },
                      { code: 'OWNER', label: 'Beneficial Owner / Shareholder', inverseLabel: 'Owned Entity' },
                      { code: 'SUBSIDIARY', label: 'Subsidiary', inverseLabel: 'Parent Company' },
                      { code: 'PARENT_COMPANY', label: 'Parent Company', inverseLabel: 'Subsidiary' },
                      { code: 'PRIMARY_CONTACT', label: 'Primary Contact', inverseLabel: 'Represented Entity' },
                      { code: 'BILLING_CONTACT', label: 'Billing Contact', inverseLabel: 'Client Account' },
                      { code: 'PARTNER', label: 'Partner / Alliance', inverseLabel: 'Partner / Alliance' },
                      { code: 'CONTRACTOR', label: 'Contractor / Consultant', inverseLabel: 'Client' },
                      { code: 'ADVISOR', label: 'Advisor / Legal Counsel', inverseLabel: 'Advised Entity' },
                      { code: 'SUPPLIER', label: 'Supplier / Vendor', inverseLabel: 'Purchaser' },
                      { code: 'CLIENT', label: 'Client / Customer', inverseLabel: 'Provider' },
                      { code: 'SPOUSE', label: 'Spouse / Domestic Partner', inverseLabel: 'Spouse' },
                      { code: 'PARENT', label: 'Parent', inverseLabel: 'Child' },
                      { code: 'CHILD', label: 'Child', inverseLabel: 'Parent' },
                    ]
                ).map((rel: any) => (
                  <span
                    key={rel.code || rel.label}
                    className="px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 text-xs font-medium border border-zinc-200/80 dark:border-zinc-700/60 inline-flex items-center gap-1.5"
                  >
                    <span>{rel.label || rel.code}</span>
                    {rel.inverseLabel && rel.inverseLabel !== (rel.label || rel.code) && (
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500 font-normal">
                        ↔ {rel.inverseLabel}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
            </div>
          </div>
        )}

          {activeTab === 'fields' && (
            <div className="space-y-5 animate-in fade-in duration-150">
              {/* Custom Metadata Fields Builder */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Custom metadata fields
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Extend Directory records with tenant-specific attributes rendered in create modals, directory profiles, and lookup mappings.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenFieldModal()}
                    className={CONFIGURE_PRIMARY_BTN}
                  >
                    <Plus size={14} />
                    <span>Define custom field</span>
                  </button>
                </div>

                <div className={cn(CONFIGURE_CARD, 'overflow-hidden')}>
                  {dirConfig.customFields.length === 0 ? (
                    <div className="p-12 text-center space-y-3">
                      <div className="w-11 h-11 bg-indigo-50 dark:bg-indigo-500/15 rounded-xl flex items-center justify-center mx-auto text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/25">
                        <Sparkles size={20} />
                      </div>
                      <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
                        No custom directory fields defined yet
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                        Add custom fields such as "KYC Risk Tier", "Account Region", "NDA Signed Date", or "Vendor SLA Tier" to capture structured data on People and Organisations.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleOpenFieldModal()}
                        className={cn(CONFIGURE_PRIMARY_BTN, 'mt-2')}
                      >
                        <Plus size={14} />
                        <span>Create first field</span>
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800">
                      {dirConfig.customFields.map((field) => (
                        <div
                          key={field.id}
                          className="flex items-center justify-between p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 rounded-lg flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                              <Database size={15} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm font-medium text-zinc-900 dark:text-white">
                                  {field.label}
                                </p>
                                <Badge
                                  variant={
                                    field.scope === 'PERSON'
                                      ? 'amber'
                                      : field.scope === 'ORGANIZATION'
                                      ? 'indigo'
                                      : 'zinc'
                                  }
                                  className="text-[10px]"
                                >
                                  {field.scope === 'PERSON'
                                    ? 'Person'
                                    : field.scope === 'ORGANIZATION'
                                    ? 'Organisation'
                                    : 'All'}
                                </Badge>
                                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                                  {field.type}
                                </span>
                                {field.required && (
                                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                    Required
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono truncate">
                                customData.{field.key}
                                {field.options && field.options.length > 0
                                  ? ` • Options: [${field.options.join(', ')}]`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenFieldModal(field)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomField(field.id)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'governance' && (
            <div className="space-y-5 animate-in fade-in duration-150">
              {/* Governance & Deduplication Switches */}
              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
                <ConfigureCardHeader
                  icon={<ShieldCheck size={16} />}
                  tone="emerald"
                  title="Automated governance & deduplication"
                  description="Control pre-creation conflict checks, relationship synchronization, and scheduled duplicate scans."
                />
                <div className="space-y-3">
                  <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Pre-creation duplicate conflict guardrail
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Automatically check email, tax ID (ABN/EIN), and legal name before creating new records.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={dirConfig.requireDeduplicationCheck}
                      onChange={(e) =>
                        saveDirConfig({
                          ...dirConfig,
                          requireDeduplicationCheck: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500/20 cursor-pointer shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Auto-synchronize primary organisation & relationship graph
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Automatically create or update an EMPLOYEE PartyRelationship when a Person's Primary Organisation is assigned.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={dirConfig.autoCreatePrimaryOrgRelationship}
                      onChange={(e) =>
                        saveDirConfig({
                          ...dirConfig,
                          autoCreatePrimaryOrgRelationship: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500/20 cursor-pointer shrink-0"
                    />
                  </label>

                  {/* Automated Deduplication Procedure Schedule */}
                  <div className="p-4 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200/80 dark:border-zinc-800 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <Clock size={15} />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                            Automated deduplication procedure schedule
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Configure how often Aurora automatically scans, flags, or merges duplicate entities.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={runningDedupeProcedure}
                        onClick={handleRunDedupeProcedure}
                        className={cn(CONFIGURE_PRIMARY_BTN, 'shrink-0')}
                      >
                        {runningDedupeProcedure ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Play size={12} className="fill-current" />
                        )}
                        <span>{runningDedupeProcedure ? 'Running...' : 'Run now'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 block mb-1.5">
                          Procedure frequency
                        </label>
                        <select
                          value={dirConfig.dedupeSchedule?.frequency || 'DAILY'}
                          onChange={(e) =>
                            saveDirConfig({
                              ...dirConfig,
                              dedupeSchedule: {
                                ...(dirConfig.dedupeSchedule || {
                                  enabled: true,
                                  frequency: 'DAILY',
                                  autoMergeExact: false,
                                  sensitivity: 'BALANCED',
                                }),
                                frequency: e.target.value as any,
                                enabled: e.target.value !== 'OFF',
                              },
                            })
                          }
                          className={CONFIGURE_SELECT}
                        >
                          <option value="OFF">Disabled (Manual Only)</option>
                          <option value="HOURLY">Every Hour</option>
                          <option value="EVERY_6_HOURS">Every 6 Hours</option>
                          <option value="DAILY">Daily</option>
                          <option value="WEEKLY">Weekly (Every Sunday)</option>
                          <option value="MONTHLY">Monthly (1st of month)</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 block mb-1.5">
                          Preferred run time
                        </label>
                        <input
                          type="time"
                          value={dirConfig.dedupeSchedule?.time || '02:00'}
                          onChange={(e) =>
                            saveDirConfig({
                              ...dirConfig,
                              dedupeSchedule: {
                                ...(dirConfig.dedupeSchedule || {
                                  enabled: true,
                                  frequency: 'DAILY',
                                  autoMergeExact: false,
                                  sensitivity: 'BALANCED',
                                }),
                                time: e.target.value,
                              },
                            })
                          }
                          className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 block mb-1.5">
                          Matching sensitivity
                        </label>
                        <select
                          value={dirConfig.dedupeSchedule?.sensitivity || 'BALANCED'}
                          onChange={(e) =>
                            saveDirConfig({
                              ...dirConfig,
                              dedupeSchedule: {
                                ...(dirConfig.dedupeSchedule || {
                                  enabled: true,
                                  frequency: 'DAILY',
                                  autoMergeExact: false,
                                  sensitivity: 'BALANCED',
                                }),
                                sensitivity: e.target.value as any,
                              },
                            })
                          }
                          className={CONFIGURE_SELECT}
                        >
                          <option value="STRICT">Strict (Tax ID & Email Only)</option>
                          <option value="BALANCED">Balanced (+ Phone & Clean Name)</option>
                          <option value="AGGRESSIVE">Aggressive (Phonetic & Fuzzy Matching)</option>
                        </select>
                      </div>

                      <div className="flex flex-col justify-end">
                        <label className="flex items-center gap-2.5 cursor-pointer px-3 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors">
                          <input
                            type="checkbox"
                            checked={dirConfig.dedupeSchedule?.autoMergeExact || false}
                            onChange={(e) =>
                              saveDirConfig({
                                ...dirConfig,
                                dedupeSchedule: {
                                  ...(dirConfig.dedupeSchedule || {
                                    enabled: true,
                                    frequency: 'DAILY',
                                    autoMergeExact: false,
                                    sensitivity: 'BALANCED',
                                  }),
                                  autoMergeExact: e.target.checked,
                                },
                              })
                            }
                            className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500/20 cursor-pointer shrink-0"
                          />
                          <div>
                            <p className="text-xs font-medium text-zinc-900 dark:text-white leading-snug">
                              Auto-merge exact matches
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              Auto-merge 98%+ confidence matches into oldest master
                            </p>
                          </div>
                        </label>
                      </div>
                    </div>

                    {/* Run Stats */}
                    <div className="flex flex-wrap items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 pt-3 border-t border-zinc-200/80 dark:border-zinc-800 gap-2 tabular-nums">
                      <span>
                        Last procedure run:{' '}
                        <strong className="font-medium text-zinc-800 dark:text-zinc-200">
                          {dirConfig.dedupeSchedule?.lastRunAt
                            ? new Date(dirConfig.dedupeSchedule.lastRunAt).toLocaleString()
                            : 'Never run'}
                        </strong>
                        {dirConfig.dedupeSchedule?.lastRunStats && (
                          <span className="text-zinc-500 dark:text-zinc-400 ml-1">
                            ({dirConfig.dedupeSchedule.lastRunStats.partiesScanned} scanned,{' '}
                            {dirConfig.dedupeSchedule.lastRunStats.autoMergedCount || 0} merged,{' '}
                            {dirConfig.dedupeSchedule.lastRunStats.clustersFound} flagged)
                          </span>
                        )}
                      </span>
                      {dirConfig.dedupeSchedule?.nextRunAt &&
                        dirConfig.dedupeSchedule?.frequency !== 'OFF' && (
                          <span>
                            Next run:{' '}
                            <strong className="font-medium text-indigo-600 dark:text-indigo-400">
                              {new Date(dirConfig.dedupeSchedule.nextRunAt).toLocaleString()}
                            </strong>
                          </span>
                        )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
      </div>

      {/* Taxonomy Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? 'Edit Taxonomy Type' : 'Add New Taxonomy Type'}
      >
        <form onSubmit={handleSave} className="space-y-4 py-4">
          <Input
            label="Display Name"
            placeholder="e.g. Private Limited Company"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
          />
          <Input
            label="Slug / System Code"
            placeholder="e.g. PTE_LTD"
            value={formData.slug}
            onChange={(e) =>
              setFormData({
                ...formData,
                slug: e.target.value.toUpperCase().replace(/\s+/g, '_'),
              })
            }
            required
            disabled={!!editingItem}
          />
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Description
            </label>
            <textarea
              className="w-full rounded-lg px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200/80 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className={CONFIGURE_SECONDARY_BTN}
            >
              Cancel
            </button>
            <button type="submit" className={CONFIGURE_PRIMARY_BTN}>
              Save changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Custom Field Modal */}
      <Modal
        isOpen={isFieldModalOpen}
        onClose={() => setIsFieldModalOpen(false)}
        title={editingField ? 'Edit custom directory field' : 'Define custom directory field'}
      >
        <form onSubmit={handleSaveCustomField} className="space-y-4 py-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Field Label"
              placeholder="e.g. KYC Risk Rating"
              value={fieldForm.label}
              onChange={(e) =>
                setFieldForm({
                  ...fieldForm,
                  label: e.target.value,
                  key:
                    editingField?.key ||
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '_')
                      .replace(/^_|_$/g, ''),
                })
              }
              required
            />
            <Input
              label="JSON Field Key"
              placeholder="e.g. kyc_risk_rating"
              value={fieldForm.key}
              onChange={(e) =>
                setFieldForm({
                  ...fieldForm,
                  key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''),
                })
              }
              required
              disabled={!!editingField}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Data Type"
              value={fieldForm.type}
              onChange={(e) => setFieldForm({ ...fieldForm, type: e.target.value as any })}
              options={[
                { label: 'Text', value: 'text' },
                { label: 'Dropdown Select', value: 'select' },
                { label: 'Number', value: 'number' },
                { label: 'Currency Amount', value: 'currency' },
                { label: 'Date', value: 'date' },
                { label: 'Boolean (Yes/No)', value: 'boolean' },
                { label: 'URL / Link', value: 'url' },
              ]}
            />
            <Select
              label="Entity Scope"
              value={fieldForm.scope}
              onChange={(e) => setFieldForm({ ...fieldForm, scope: e.target.value as any })}
              options={[
                { label: 'All Entities (People & Orgs)', value: 'ALL' },
                { label: 'People Only', value: 'PERSON' },
                { label: 'Organisations Only', value: 'ORGANIZATION' },
              ]}
            />
          </div>

          {fieldForm.type === 'select' && (
            <Input
              label="Dropdown Options (comma-separated)"
              placeholder="e.g. Low Risk, Medium Risk, High Risk, PEP"
              value={fieldForm.optionsText}
              onChange={(e) => setFieldForm({ ...fieldForm, optionsText: e.target.value })}
              required
            />
          )}

          <Input
            label="Placeholder / Help Hint (Optional)"
            placeholder="e.g. Select verified tier..."
            value={fieldForm.placeholder}
            onChange={(e) => setFieldForm({ ...fieldForm, placeholder: e.target.value })}
          />

          <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={fieldForm.required}
              onChange={(e) => setFieldForm({ ...fieldForm, required: e.target.checked })}
              className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500/20 cursor-pointer"
            />
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Mark field as required during entity creation
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200/80 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setIsFieldModalOpen(false)}
              className={CONFIGURE_SECONDARY_BTN}
            >
              Cancel
            </button>
            <button type="submit" disabled={savingConfig} className={CONFIGURE_PRIMARY_BTN}>
              {savingConfig && <Loader2 size={12} className="animate-spin" />}
              <span>{editingField ? 'Update field' : 'Add custom field'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </SettingsSubNavLayout>
  );
};

const TaxonomyList = ({
  title,
  items,
  loading,
  onAdd,
  onEdit,
  onDelete,
  addLabel = 'Add schema',
}: {
  title: string;
  items: Taxonomy[];
  loading: boolean;
  onAdd: () => void;
  onEdit: (item: Taxonomy) => void;
  onDelete: (id: string) => void;
  addLabel?: string;
}) => (
  <div className="space-y-4">
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">{title}</h3>
      <button
        type="button"
        onClick={onAdd}
        className={CONFIGURE_PRIMARY_BTN}
      >
        <Plus size={14} />
        <span>{addLabel}</span>
      </button>
    </div>
    <div className={cn(CONFIGURE_CARD, 'overflow-hidden min-h-[200px]')}>
      {loading ? (
        <PageLoader variant="compact" label="Loading taxonomies..." className="py-20" />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-zinc-400">
          <Database size={36} className="mb-3 opacity-25" />
          <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">No records found</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Add your first type to get started</p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800">
          {items.map((item) => (
            <TaxonomyItem
              key={item.id}
              item={item}
              onEdit={() => onEdit(item)}
              onDelete={() => onDelete(item.id)}
            />
          ))}
        </div>
      )}
    </div>
  </div>
);

const TaxonomyItem = ({
  item,
  onEdit,
  onDelete,
}: {
  item: Taxonomy;
  onEdit: () => void;
  onDelete: () => void;
}) => (
  <div className="flex items-center justify-between p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors">
    <div className="flex items-center gap-3">
      <div className="w-8 h-8 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 shrink-0">
        <Database size={15} />
      </div>
      <div>
        <p className="text-sm font-medium text-zinc-900 dark:text-white">{item.name}</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
          {item.slug} • {item.usage} records active
        </p>
      </div>
    </div>
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onEdit}
        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
      >
        <Edit3 size={15} />
      </button>
      <button
        type="button"
        onClick={onDelete}
        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
      >
        <Trash2 size={15} />
      </button>
    </div>
  </div>
);
