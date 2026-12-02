import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Search,
  Filter,
  Plus,
  Inbox,
  Building2,
  User,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Star,
  Mail,
  Phone,
  Copy,
  Check,
  Download,
  GitMerge,
  LayoutList,
  Columns,
  LayoutGrid,
  Sparkles,
  AlertTriangle,
  ExternalLink,
  Layers,
  Link2,
  CheckCircle2,
  Trash2,
  Tag,
  RefreshCw,
  Clock,
  Settings2,
  Play,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { cn } from '../../lib/utils';
import { PendingApprovals } from '../../components/Platform/PendingApprovals';
import { CreatePartyModal } from '../../components/Platform/CreatePartyModal';
import { Breadcrumbs } from '../../components/Navigation/Breadcrumbs';
import { EntityAvatarUpload } from '../../components/Platform/EntityAvatarUpload';
import { UserProfileTrigger } from '../../components/Common/UserPresenceBadge';
import { PartyProfileTrigger } from '../../context/PartyProfileCardContext';
import { useRegisterActiveEntity } from '../../context/ActiveEntityContext';
import { Modal } from '../../components/UI/TabsAndModal';
import { Button, Badge } from '../../components/UI/Primitives';
import { toast } from 'sonner';
import { PageLoader } from '../../components/UI/PageLoader';

const CLASSIFICATION_STYLES: Record<string, string> = {
  CLIENT: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  CUSTOMER: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  SUPPLIER: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  VENDOR: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  PARTNER: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  VIP: 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
  PROSPECT: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  INVESTOR: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  CONTRACTOR: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
};

const AVATAR_TONES = [
  'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
];

const getAvatarTone = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
};

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

const formatClassification = (tag: string) => {
  if (!tag) return '';
  const upper = tag.toUpperCase();
  if (upper === 'VIP') return 'VIP';
  return tag
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

const formatOrgStructure = (val?: string | null) => {
  if (!val) return '';
  const map: Record<string, string> = {
    PTE_LTD: 'Pte Ltd',
    PTY_LTD: 'Pty Ltd',
    LLC: 'LLC',
    INC: 'Inc.',
    LTD: 'Ltd',
    PLC: 'PLC',
    SOLE_TRADER: 'Sole trader',
    PARTNERSHIP: 'Partnership',
    TRUST: 'Trust',
    NON_PROFIT: 'Non-profit',
    GOVERNMENT: 'Government',
  };
  if (map[val.toUpperCase()]) return map[val.toUpperCase()];
  return val
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());
};

const formatStatusLabel = (status?: string | null) => {
  if (!status) return 'Active';
  const cleaned = String(status).replace(/_/g, ' ').toLowerCase();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
};

export const PeopleOrgDirectory = () => {
  const navigate = useNavigate();
  const { tenant } = usePlatform();
  const { session } = useAuth();

  const [activeTab, setActiveTab] = useState<'all' | 'pending'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'split' | 'cards'>('table');
  const [entities, setEntities] = useState<any[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    peopleCount: 0,
    orgCount: 0,
    verifiedCount: 0,
    flaggedCount: 0,
    pendingCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState({
    type: 'ALL' as 'ALL' | 'PERSON' | 'ORGANIZATION',
    status: 'ALL' as string,
    classification: 'ALL' as string,
    accountOwnerMemberId: 'ALL' as string,
    isStarred: false,
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);

  // Split inspector state
  const [selectedInspectorId, setSelectedInspectorId] = useState<string | null>(null);
  const [inspectorData, setInspectorData] = useState<any | null>(null);
  const [inspectorLinked, setInspectorLinked] = useState<any | null>(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);

  // Register active inspector entity for AI assistant when split view is open
  const activeInspectorContext = useMemo(() => {
    if (viewMode !== 'split' || !inspectorData || !inspectorData.id) return null;
    const isPerson = inspectorData.partyType === 'PERSON' || inspectorData.type === 'INDIVIDUAL';
    const domain = isPerson ? ('directory_person' as const) : ('directory_org' as const);
    const title = inspectorData.displayName || (isPerson ? `${inspectorData.person?.firstName || ''} ${inspectorData.person?.lastName || ''}`.trim() : 'Directory Entity');
    const subtitle = isPerson
      ? (inspectorData.person?.jobTitle ? `${inspectorData.person.jobTitle}${inspectorData.primaryOrganization ? ` at ${inspectorData.primaryOrganization.displayName}` : ''}` : 'Individual Contact')
      : (inspectorData.organization?.industry || 'Organization');

    return {
      domain,
      id: String(inspectorData.id),
      title,
      subtitle: `${subtitle} • ${inspectorData.status || 'Active'}`,
      status: inspectorData.status || 'Active',
      keyAttributes: {
        'Entity Type': isPerson ? 'Individual (Person)' : 'Organization (Company)',
        'Code': inspectorData.partyCode || null,
        'Email': inspectorData.email || null,
        'Phone': inspectorData.phone || null,
        'Job Title': inspectorData.person?.jobTitle || null,
        'Organization': inspectorData.primaryOrganization?.displayName || null,
        'Lifecycle Stage': inspectorData.stage || inspectorData.status || null,
        'Lifetime Value': inspectorData.financialSnapshot?.lifetimeValue ? `$${Number(inspectorData.financialSnapshot.lifetimeValue).toLocaleString()}` : null,
        'Outstanding AR': inspectorData.financialSnapshot?.outstandingAR ? `$${Number(inspectorData.financialSnapshot.outstandingAR).toLocaleString()}` : null,
      },
      relatedCounts: {
        documents: inspectorData.linkedSummary?.totalLinked || undefined,
      },
      rawUrl: window.location.pathname + window.location.search,
    };
  }, [viewMode, inspectorData]);

  useRegisterActiveEntity(activeInspectorContext, {
    priority: 20,
    enabled: viewMode === 'split' && Boolean(inspectorData?.id),
  });

  // Deduplication Studio modal
  const [isDedupeModalOpen, setIsDedupeModalOpen] = useState(false);
  const [duplicateClusters, setDuplicateClusters] = useState<any[]>([]);
  const [loadingDuplicates, setLoadingDuplicates] = useState(false);
  const [mergingClusterId, setMergingClusterId] = useState<string | null>(null);
  const [selectedMasterByCluster, setSelectedMasterByCluster] = useState<Record<string, string>>({});
  const [showScheduleConfig, setShowScheduleConfig] = useState(false);
  const [runningProcedure, setRunningProcedure] = useState(false);
  const [dedupeSchedule, setDedupeSchedule] = useState<{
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
  }>({
    enabled: true,
    frequency: 'DAILY',
    time: '02:00',
    autoMergeExact: false,
    sensitivity: 'BALANCED',
  });

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const getToken = useCallback(() => {
    return (
      (import.meta as any).env?.VITE_DEV_TOKEN ||
      session?.access_token ||
      localStorage.getItem('aurora_token')
    );
  }, [session?.access_token]);

  const getHeaders = useCallback(() => {
    const token = getToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-tenant-id': tenant?.id || '',
    };
  }, [getToken, tenant?.id]);

  const fetchEntities = useCallback(
    async (pageNum = 1, currentLimit = pageSize) => {
      const token = getToken();
      if (!tenant?.id || !token) return;
      try {
        setLoading(true);
        const params = new URLSearchParams({
          page: String(pageNum),
          limit: String(currentLimit),
        });
        if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
        if (filters.type !== 'ALL') params.set('partyType', filters.type);
        if (filters.status !== 'ALL') params.set('status', filters.status);
        if (filters.classification !== 'ALL') params.set('classification', filters.classification);
        if (filters.accountOwnerMemberId !== 'ALL')
          params.set('accountOwnerMemberId', filters.accountOwnerMemberId);
        if (filters.isStarred) params.set('isStarred', 'true');

        const res = await fetch(`${API_BASE_URL}/api/people-organisations?${params.toString()}`, {
          headers: getHeaders(),
        });
        const data = await res.json();
        if (!res.ok) {
          setEntities([]);
          setTotalCount(0);
          setTotalPages(1);
        } else {
          const newEntities = Array.isArray(data) ? data : data.parties || [];
          if (data.stats) {
            setStats(data.stats);
          }
          setEntities(newEntities);
          const total = data.total ?? newEntities.length;
          setTotalCount(total);
          setTotalPages(data.totalPages ?? Math.max(1, Math.ceil(total / currentLimit)));
          setHasMore(data.total ? pageNum * currentLimit < data.total : false);
          if (viewMode === 'split' && !selectedInspectorId && newEntities.length > 0) {
            setSelectedInspectorId(newEntities[0].id);
          }
        }
      } catch (err) {
        console.error('Failed to fetch entities:', err);
      } finally {
        setLoading(false);
      }
    },
    [tenant?.id, getToken, debouncedSearch, filters, getHeaders, viewMode, selectedInspectorId, pageSize]
  );

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filters]);

  useEffect(() => {
    fetchEntities(page, pageSize);
  }, [page, pageSize, debouncedSearch, filters, tenant?.id, session?.access_token]);

  useEffect(() => {
    const handler = () => fetchEntities(page, pageSize);
    window.addEventListener('aurora:directory-updated', handler);
    return () => window.removeEventListener('aurora:directory-updated', handler);
  }, [fetchEntities, page, pageSize]);

  // Fetch Split Inspector 360° details when selectedInspectorId changes
  useEffect(() => {
    if (viewMode !== 'split' || !selectedInspectorId || !tenant?.id) return;
    let cancelled = false;
    const loadInspector = async () => {
      setInspectorLoading(true);
      try {
        const [cardRes, linkedRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/people-organisations/${selectedInspectorId}/profile-card`, {
            headers: getHeaders(),
          }),
          fetch(
            `${API_BASE_URL}/api/people-organisations/${selectedInspectorId}/linked-everything?includeRollup=true`,
            { headers: getHeaders() }
          ),
        ]);
        if (!cancelled) {
          if (cardRes.ok) setInspectorData(await cardRes.json());
          if (linkedRes.ok) setInspectorLinked(await linkedRes.json());
        }
      } catch (err) {
        console.error('Failed to load split inspector:', err);
      } finally {
        if (!cancelled) setInspectorLoading(false);
      }
    };
    loadInspector();
    return () => {
      cancelled = true;
    };
  }, [viewMode, selectedInspectorId, tenant?.id, getHeaders]);

  const handleLoadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    fetchEntities(nextPage, true);
  };

  const handleToggleStar = async (e: React.MouseEvent, entity: any) => {
    e.stopPropagation();
    const nextStar = !entity.isStarred;
    setEntities((prev) =>
      prev.map((item) => (item.id === entity.id ? { ...item, isStarred: nextStar } : item))
    );
    try {
      await fetch(`${API_BASE_URL}/api/people-organisations/${entity.id}`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ isStarred: nextStar }),
      });
    } catch {
      toast.error('Failed to update star status');
    }
  };

  const handleCopy = (e: React.MouseEvent, value: string, idKey: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(value);
    setCopiedId(idKey);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopiedId(null), 1500);
  };

  // Deduplication Studio & Schedule Automation
  const fetchDedupeSchedule = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/people-organisations/dedupe-schedule`, {
        headers: getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setDedupeSchedule(data);
      }
    } catch (err) {
      console.error('Failed to fetch dedupe schedule:', err);
    }
  };

  const handleUpdateSchedule = async (updates: Partial<typeof dedupeSchedule>) => {
    try {
      const next = { ...dedupeSchedule, ...updates };
      setDedupeSchedule(next);
      const res = await fetch(`${API_BASE_URL}/api/people-organisations/dedupe-schedule`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        const data = await res.json();
        setDedupeSchedule(data);
        toast.success('Deduplication procedure schedule updated');
      }
    } catch (err) {
      toast.error('Failed to update dedupe schedule');
    }
  };

  const handleRunDedupeProcedure = async () => {
    setRunningProcedure(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/people-organisations/dedupe-schedule/run`, {
        method: 'POST',
        headers: getHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run procedure');

      setDuplicateClusters(data.clusters || []);
      const initialMasters: Record<string, string> = {};
      (data.clusters || []).forEach((c: any) => {
        if (c.parties?.[0]?.id) {
          initialMasters[c.id] = c.parties[0].id;
        }
      });
      setSelectedMasterByCluster(initialMasters);

      toast.success(
        `Dedupe procedure completed! Scanned ${data.partiesScanned} records, auto-merged ${data.autoMergedCount || 0}, ${data.clustersFound} clusters remaining.`
      );
      fetchDedupeSchedule();
      fetchEntities(1, false);
      window.dispatchEvent(new CustomEvent('aurora:directory-updated'));
    } catch (err: any) {
      toast.error(err.message || 'Procedure run failed');
    } finally {
      setRunningProcedure(false);
    }
  };

  const handleOpenDedupeStudio = async () => {
    setIsDedupeModalOpen(true);
    setLoadingDuplicates(true);
    fetchDedupeSchedule();
    try {
      const res = await fetch(`${API_BASE_URL}/api/people-organisations/duplicates`, {
        headers: getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        const clusters = data.clusters || [];
        setDuplicateClusters(clusters);
        const initialMasters: Record<string, string> = {};
        clusters.forEach((c: any) => {
          if (c.parties?.[0]?.id) {
            initialMasters[c.id] = c.parties[0].id;
          }
        });
        setSelectedMasterByCluster(initialMasters);
      }
    } catch (err) {
      toast.error('Failed to scan directory for duplicates');
    } finally {
      setLoadingDuplicates(false);
    }
  };

  const handleMergeCluster = async (cluster: any) => {
    const masterId = selectedMasterByCluster[cluster.id] || cluster.parties?.[0]?.id;
    const duplicatePartyIds = (cluster.parties || [])
      .map((p: any) => p.id)
      .filter((id: string) => id !== masterId);

    if (!masterId || duplicatePartyIds.length === 0) return;

    setMergingClusterId(cluster.id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/people-organisations/${masterId}/merge`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ duplicatePartyIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Merge failed');

      toast.success(
        `Merged ${duplicatePartyIds.length} duplicate record(s) into master entity & re-linked all platform records`
      );
      setDuplicateClusters((prev) => prev.filter((c) => c.id !== cluster.id));
      window.dispatchEvent(new CustomEvent('aurora:directory-updated'));
      fetchEntities(1, false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to merge entities');
    } finally {
      setMergingClusterId(null);
    }
  };

  // Bulk Actions
  const toggleSelectAll = () => {
    if (selectedIds.size === entities.length && entities.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(entities.map((e) => e.id)));
    }
  };

  const toggleSelectEntity = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const executeBulkAction = async (action: string, payload?: any) => {
    if (selectedIds.size === 0) return;
    setBulkLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/people-organisations/bulk`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          ids: Array.from(selectedIds),
          action,
          payload,
        }),
      });
      if (!res.ok) throw new Error('Bulk operation failed');
      toast.success(`Updated ${selectedIds.size} directory entities`);
      setSelectedIds(new Set());
      window.dispatchEvent(new CustomEvent('aurora:directory-updated'));
      fetchEntities(1, false);
    } catch (err: any) {
      toast.error(err.message || 'Bulk action failed');
    } finally {
      setBulkLoading(false);
    }
  };

  // CSV Export
  const handleExportCsv = () => {
    if (entities.length === 0) {
      toast.error('No records to export');
      return;
    }
    const headers = [
      'Party Code',
      'Display Name',
      'Type',
      'Status',
      'Email',
      'Phone',
      'Mobile',
      'Website',
      'Job Title / Structure',
      'Primary Org / Tax ID',
      'Classifications',
      'Account Owner',
      'Created At',
    ];
    const rows = entities.map((e) => [
      e.partyCode || '',
      e.displayName || '',
      e.partyType || '',
      e.status || '',
      e.email || '',
      e.phone || '',
      e.mobile || '',
      e.website || '',
      e.partyType === 'PERSON'
        ? e.person?.jobTitle || ''
        : e.organization?.orgStructureType || '',
      e.partyType === 'PERSON'
        ? e.person?.primaryOrgName || ''
        : e.organization?.taxIdentifier || '',
      Array.isArray(e.classifications) ? e.classifications.join(';') : '',
      e.accountOwner?.name || '',
      e.createdAt ? new Date(e.createdAt).toISOString() : '',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers, ...rows]
        .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `aurora-directory-${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${entities.length} records to CSV`);
  };

  const activeFilterCount =
    (filters.type !== 'ALL' ? 1 : 0) +
    (filters.status !== 'ALL' ? 1 : 0) +
    (filters.classification !== 'ALL' ? 1 : 0) +
    (filters.accountOwnerMemberId !== 'ALL' ? 1 : 0) +
    (filters.isStarred ? 1 : 0);

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push('...');
      const start = Math.max(2, page - 1);
      const end = Math.min(totalPages - 1, page + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (page < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  const pageNumbers = getPageNumbers();

  return (
    <div className="flex flex-col w-full flex-1 min-h-0 h-full bg-white dark:bg-zinc-950 overflow-hidden relative">
      {/* Top Bar: Aligned with Workspace Table.tsx Header & Search Pill */}
      <div className="sticky top-0 z-30 bg-white dark:bg-zinc-950 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Left: Title, Count & Left-Aligned Search Pill */}
        <div className="flex items-center gap-3 flex-wrap min-w-0">
          <h1 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-1.5 shrink-0">
            <span>Directory</span>
            <span className="text-[11px] font-normal text-zinc-400 font-mono">({totalCount})</span>
          </h1>

          {/* Google-style Tonal Search Pill (matching Table.tsx) */}
          <div className="relative w-56 sm:w-64 focus-within:sm:w-72 h-8 flex items-center transition-all duration-200">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none"
              size={14}
            />
            <input
              type="text"
              placeholder="Search people and organisations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 bg-zinc-100/85 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus:bg-white dark:focus:bg-zinc-900 border border-transparent focus:border-indigo-400/80 dark:focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/15 rounded-full pl-8.5 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
                title="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Right: Clean Utility Icon Actions & Primary Pill Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => fetchEntities(page, pageSize)}
            className="flex items-center justify-center w-8 h-8 rounded-full text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Refresh directory"
          >
            <RefreshCw size={14} className={cn(loading && 'animate-spin')} />
          </button>

          <button
            type="button"
            onClick={handleOpenDedupeStudio}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium transition-colors cursor-pointer select-none"
            title="Find and merge duplicates"
          >
            <GitMerge size={13} className="text-zinc-500 shrink-0" />
            <span className="hidden lg:inline">Merge & fix</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center justify-center w-8 h-8 rounded-full text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Export to CSV"
          >
            <Download size={14} />
          </button>

          {/* View Switcher */}
          <div className="flex items-center p-0.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 mx-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="List view"
              className={cn(
                'p-1.5 rounded-full transition-all cursor-pointer',
                viewMode === 'table'
                  ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              )}
            >
              <LayoutList size={13} />
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('split');
                if (!selectedInspectorId && entities.length > 0) {
                  setSelectedInspectorId(entities[0].id);
                }
              }}
              title="Split view"
              className={cn(
                'p-1.5 rounded-full transition-all cursor-pointer',
                viewMode === 'split'
                  ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              )}
            >
              <Columns size={13} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              title="Grid view"
              className={cn(
                'p-1.5 rounded-full transition-all cursor-pointer',
                viewMode === 'cards'
                  ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              )}
            >
              <LayoutGrid size={13} />
            </button>
          </div>

          {/* Primary Create Pill Button */}
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center gap-1.5 h-8 px-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-medium text-xs transition-all shadow-xs cursor-pointer select-none active:scale-[0.98]"
          >
            <Plus size={14} />
            <span>Add entity</span>
          </button>
        </div>
      </div>

      {/* Filter Chips Bar: Material 3 Tonal Filter Chips */}
      <div className="px-5 pb-2.5 border-b border-zinc-200/70 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Type Chips */}
          {(['ALL', 'PERSON', 'ORGANIZATION'] as const).map((t) => {
            const active = filters.type === t && activeTab === 'all';
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setActiveTab('all');
                  setFilters((f) => ({ ...f, type: t }));
                }}
                className={cn(
                  'h-7.5 px-3 rounded-lg text-xs font-medium transition-all cursor-pointer border',
                  active
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                )}
              >
                {t === 'ALL' ? 'All' : t === 'PERSON' ? 'People' : 'Organisations'}
              </button>
            );
          })}

          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 mx-0.5 hidden sm:block" />

          {/* Label Filter Dropdown Chip */}
          <div className="relative">
            <Tag
              size={12}
              className={cn(
                'absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none',
                filters.classification !== 'ALL'
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-zinc-400'
              )}
            />
            <select
              value={filters.classification}
              onChange={(e) => {
                setActiveTab('all');
                setFilters((f) => ({ ...f, classification: e.target.value }));
              }}
              className={cn(
                'h-7.5 pl-7 pr-7 rounded-lg text-xs font-medium border appearance-none transition-all cursor-pointer focus:outline-none',
                filters.classification !== 'ALL'
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
              )}
            >
              <option value="ALL">All labels</option>
              <option value="CLIENT">Clients</option>
              <option value="SUPPLIER">Suppliers</option>
              <option value="PARTNER">Partners</option>
              <option value="PROSPECT">Prospects</option>
              <option value="VIP">VIP</option>
              <option value="CONTRACTOR">Contractors</option>
            </select>
            <ChevronDown
              size={12}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
            />
          </div>

          {/* Starred Chip */}
          <button
            type="button"
            onClick={() => setFilters((f) => ({ ...f, isStarred: !f.isStarred }))}
            title="Show starred contacts"
            className={cn(
              'flex h-7.5 items-center gap-1.5 px-3 rounded-lg border text-xs font-medium transition-all cursor-pointer',
              filters.isStarred
                ? 'border-amber-300/80 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
            )}
          >
            <Star size={12} className={filters.isStarred ? 'fill-amber-500 text-amber-500' : ''} />
            <span>Starred</span>
          </button>

          {/* More Filters Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                'flex h-7.5 items-center gap-1.5 px-3 rounded-lg border transition-all text-xs font-medium cursor-pointer',
                filters.status !== 'ALL'
                  ? 'border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 bg-indigo-50 dark:bg-indigo-500/15 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
              )}
            >
              <Filter size={12} />
              <span>Status</span>
              {filters.status !== 'ALL' && (
                <span className="text-indigo-600 dark:text-indigo-300">
                  · {formatStatusLabel(filters.status)}
                </span>
              )}
            </button>

            <AnimatePresence>
              {showFilters && (
                <motion.div
                  initial={{ opacity: 0, y: 4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  className="absolute top-full left-0 mt-1.5 w-80 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl z-50 p-4 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      Filter directory
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setFilters({
                          type: 'ALL',
                          status: 'ALL',
                          classification: 'ALL',
                          accountOwnerMemberId: 'ALL',
                          isStarred: false,
                        })
                      }
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-500 cursor-pointer"
                    >
                      Reset all
                    </button>
                  </div>

                  <FilterGroup
                    label="Status"
                    options={[
                      { id: 'ALL', label: 'All' },
                      { id: 'VERIFIED', label: 'Verified' },
                      { id: 'ACTIVE', label: 'Active' },
                      { id: 'PENDING_REVIEW', label: 'Pending' },
                      { id: 'FLAGGED', label: 'Flagged' },
                      { id: 'INACTIVE', label: 'Inactive' },
                    ]}
                    value={filters.status}
                    onChange={(v) => setFilters({ ...filters, status: v })}
                  />

                  <FilterGroup
                    label="Label"
                    options={[
                      { id: 'ALL', label: 'All' },
                      { id: 'CLIENT', label: 'Client' },
                      { id: 'SUPPLIER', label: 'Supplier' },
                      { id: 'PARTNER', label: 'Partner' },
                      { id: 'PROSPECT', label: 'Prospect' },
                      { id: 'VIP', label: 'VIP' },
                      { id: 'INVESTOR', label: 'Investor' },
                      { id: 'CONTRACTOR', label: 'Contractor' },
                    ]}
                    value={filters.classification}
                    onChange={(v) => setFilters({ ...filters, classification: v })}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Pending Approvals Toggle if any exist */}
          {(stats.pendingCount > 0 || stats.flaggedCount > 0) && (
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'pending' ? 'all' : 'pending')}
              className={cn(
                'flex h-7.5 items-center gap-1.5 px-3 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                activeTab === 'pending'
                  ? 'border-amber-300/80 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
              )}
            >
              <Inbox size={12} className="text-amber-500" />
              <span>Pending ({stats.pendingCount + stats.flaggedCount})</span>
            </button>
          )}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() =>
                setFilters({
                  type: 'ALL',
                  status: 'ALL',
                  classification: 'ALL',
                  accountOwnerMemberId: 'ALL',
                  isStarred: false,
                })
              }
              className="h-7.5 px-2.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 rounded-lg transition-colors cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Floating Bulk Action Ribbon */}
      <AnimatePresence>
        {selectedIds.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-zinc-900 dark:bg-zinc-800 text-white border border-white/10 shadow-2xl flex flex-wrap items-center justify-between gap-3 z-50 max-w-2xl"
          >
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-500 text-xs font-medium">
                {selectedIds.size} selected
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                disabled={bulkLoading}
                onClick={() => executeBulkAction('UPDATE_STATUS', { status: 'VERIFIED' })}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckCircle2 size={13} className="text-emerald-400" /> Verify
              </button>
              <button
                type="button"
                disabled={bulkLoading}
                onClick={() => executeBulkAction('ADD_CLASSIFICATION', { classification: 'CLIENT' })}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Tag size={13} className="text-indigo-300" /> Client
              </button>
              <button
                type="button"
                disabled={bulkLoading}
                onClick={() => executeBulkAction('ADD_CLASSIFICATION', { classification: 'VIP' })}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles size={13} className="text-amber-300" /> VIP
              </button>
              <button
                type="button"
                disabled={bulkLoading}
                onClick={() => {
                  if (confirm(`Delete ${selectedIds.size} selected directory records?`)) {
                    executeBulkAction('DELETE');
                  }
                }}
                className="px-3 py-1 rounded-full bg-rose-500/85 hover:bg-rose-500 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 size={13} /> Delete
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-xs text-zinc-400 hover:text-white px-2 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 w-full min-h-0 flex flex-col relative z-10 overflow-hidden bg-white dark:bg-zinc-950">
        {activeTab === 'pending' ? (
          <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
            <PendingApprovals onRefresh={() => fetchEntities(1, false)} />
          </div>
        ) : viewMode === 'table' ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto overflow-x-auto custom-scrollbar min-h-0">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm border-b border-zinc-200/80 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400 select-none">
                  <tr>
                    <th className="py-2.5 pl-5 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={entities.length > 0 && selectedIds.size === entities.length}
                        ref={(el) => {
                          if (el)
                            el.indeterminate =
                              selectedIds.size > 0 && selectedIds.size < entities.length;
                        }}
                        onChange={toggleSelectAll}
                        className="w-3.5 h-3.5 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500/30 cursor-pointer align-middle"
                        title={
                          selectedIds.size === entities.length && entities.length > 0
                            ? 'Deselect all'
                            : 'Select all'
                        }
                      />
                    </th>
                    <th className="py-2.5 px-3 font-medium">Name</th>
                    <th className="py-2.5 px-3 font-medium">Role & organisation</th>
                    <th className="py-2.5 px-3 font-medium">Contact</th>
                    <th className="py-2.5 px-3 font-medium">Labels</th>
                    <th className="py-2.5 px-3 font-medium">Owner</th>
                    <th className="py-2.5 px-3 font-medium w-28">Status</th>
                    <th className="py-2.5 pl-2 pr-5 w-20" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-[13px]">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-20 text-center">
                        <PageLoader
                          variant="compact"
                          label="Loading directory..."
                          className="py-4"
                        />
                      </td>
                    </tr>
                  ) : entities.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-20 text-center">
                        <div className="max-w-xs mx-auto space-y-2">
                          <Users size={32} className="mx-auto text-zinc-300 dark:text-zinc-700" />
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            No matching contacts or organisations
                          </p>
                          <p className="text-xs text-zinc-500">
                            Try adjusting your search or filters, or add a new entity.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    entities.map((entity) => {
                      const isPerson = entity.partyType === 'PERSON';
                      const displayName =
                        entity.displayName ||
                        (isPerson
                          ? `${entity.person?.firstName || ''} ${entity.person?.lastName || ''}`.trim()
                          : entity.organization?.legalName || 'Unnamed entity');
                      const avatarSrc = entity.avatarUrl || entity.person?.avatarUrl;
                      const relCount =
                        (entity._count?.sourceRelationships || 0) +
                        (entity._count?.targetRelationships || 0);
                      const finCount =
                        (entity._count?.invoices || 0) +
                        (entity._count?.bills || 0) +
                        (entity._count?.posOrders || 0) +
                        (entity._count?.paymentTransactions || 0);
                      const linkedTotal = relCount + finCount;
                      const isSelected = selectedIds.has(entity.id);

                      return (
                        <tr
                          key={entity.id}
                          onClick={() => navigate(`/workspace/apps/directory/${entity.id}`)}
                          className={cn(
                            'group transition-colors cursor-pointer',
                            isSelected
                              ? 'bg-indigo-50/60 dark:bg-indigo-500/10'
                              : 'hover:bg-zinc-50/90 dark:hover:bg-zinc-900/60'
                          )}
                        >
                          {/* Checkbox */}
                          <td
                            className="py-2.5 pl-5 pr-2 w-10"
                            onClick={(e) => toggleSelectEntity(e, entity.id)}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                e.stopPropagation();
                                toggleSelectEntity(e as any, entity.id);
                              }}
                              className={cn(
                                'w-3.5 h-3.5 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500/30 cursor-pointer align-middle transition-opacity',
                                isSelected || selectedIds.size > 0
                                  ? 'opacity-100'
                                  : 'opacity-40 group-hover:opacity-100'
                              )}
                            />
                          </td>

                          {/* Name + Clean Avatar + Subtle Key */}
                          <td className="py-2.5 px-3 max-w-[280px]">
                            <PartyProfileTrigger
                              partyId={entity.id}
                              onClickBehavior="hover_only"
                              className="flex items-center gap-3 text-left group/entity min-w-0"
                            >
                              {avatarSrc ? (
                                <img
                                  src={avatarSrc}
                                  alt={displayName}
                                  className={cn(
                                    'w-8 h-8 object-cover shrink-0 bg-zinc-100 dark:bg-zinc-800',
                                    isPerson ? 'rounded-full' : 'rounded-lg'
                                  )}
                                />
                              ) : isPerson ? (
                                <div
                                  className={cn(
                                    'w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium shrink-0 select-none',
                                    getAvatarTone(displayName)
                                  )}
                                >
                                  {getInitials(displayName)}
                                </div>
                              ) : (
                                <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                                  <Building2 size={15} />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 group-hover/entity:text-indigo-600 dark:group-hover/entity:text-indigo-400 transition-colors truncate">
                                  {displayName}
                                </p>
                                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate flex items-center gap-1.5">
                                  {entity.partyCode && (
                                    <span className="font-mono">{entity.partyCode}</span>
                                  )}
                                  {!isPerson && (
                                    <>
                                      {entity.partyCode && <span>·</span>}
                                      <span>Organisation</span>
                                    </>
                                  )}
                                </p>
                              </div>
                            </PartyProfileTrigger>
                          </td>

                          {/* Role & organisation */}
                          <td className="py-3 px-3 max-w-[240px]">
                            {isPerson ? (
                              entity.person?.jobTitle || entity.person?.primaryOrgName || entity.person?.primaryOrgPartyId ? (
                                <div className="min-w-0">
                                  {entity.person?.jobTitle && (
                                    <p className="text-[13px] text-zinc-800 dark:text-zinc-200 truncate">
                                      {entity.person.jobTitle}
                                    </p>
                                  )}
                                  {entity.person?.primaryOrgPartyId ? (
                                    <div className="mt-0.5">
                                      <span
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-block max-w-full"
                                      >
                                        <PartyProfileTrigger
                                          partyId={entity.person.primaryOrgPartyId}
                                          className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline truncate max-w-full"
                                        >
                                          <span className="truncate">
                                            {entity.person.primaryOrgName || 'Organisation'}
                                          </span>
                                        </PartyProfileTrigger>
                                      </span>
                                    </div>
                                  ) : entity.person?.primaryOrgName ? (
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                      {entity.person.primaryOrgName}
                                    </p>
                                  ) : null}
                                </div>
                              ) : (
                                <span className="text-xs text-zinc-300 dark:text-zinc-700">—</span>
                              )
                            ) : (
                              <div className="min-w-0">
                                <p className="text-[13px] text-zinc-800 dark:text-zinc-200 truncate">
                                  {entity.organization?.tradingName ||
                                    formatOrgStructure(entity.organization?.orgStructureType) ||
                                    entity.organization?.industry ||
                                    'Organisation'}
                                </p>
                                {entity.organization?.taxIdentifier && (
                                  <p className="text-xs text-zinc-400 font-mono truncate mt-0.5">
                                    {entity.organization.taxIdentifier}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Contact */}
                          <td className="py-2.5 px-3 max-w-[220px]">
                            {entity.email || entity.phone || entity.mobile ? (
                              <div className="space-y-0.5 min-w-0">
                                {entity.email && (
                                  <div className="flex items-center gap-1 min-w-0">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        navigate(
                                          `/workspace/apps/inbox?composeTo=${encodeURIComponent(
                                            entity.email
                                          )}&partyId=${entity.id}`
                                        );
                                      }}
                                      className="text-[13px] text-zinc-700 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 truncate cursor-pointer"
                                      title="Compose email"
                                    >
                                      {entity.email}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) =>
                                        handleCopy(e, entity.email, `email-${entity.id}`)
                                      }
                                      className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-1 rounded-full hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-all shrink-0 cursor-pointer"
                                      title="Copy email"
                                    >
                                      {copiedId === `email-${entity.id}` ? (
                                        <Check size={11} className="text-emerald-500" />
                                      ) : (
                                        <Copy size={11} />
                                      )}
                                    </button>
                                  </div>
                                )}
                                {(entity.phone || entity.mobile) && (
                                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                    {entity.phone || entity.mobile}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-zinc-300 dark:text-zinc-700">—</span>
                            )}
                          </td>

                          {/* Labels (Soft Google-style Tonal Chips) */}
                          <td className="py-2.5 px-3">
                            {Array.isArray(entity.classifications) &&
                            entity.classifications.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 max-w-[180px]">
                                {entity.classifications.slice(0, 3).map((tag: string) => (
                                  <span
                                    key={tag}
                                    className={cn(
                                      'px-2.5 py-0.5 rounded-full text-[11px] font-medium',
                                      CLASSIFICATION_STYLES[tag.toUpperCase()] ||
                                        'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                                    )}
                                  >
                                    {formatClassification(tag)}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </td>

                          {/* Owner */}
                          <td className="py-2.5 px-3">
                            {entity.accountOwner ? (
                              <span
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex max-w-full"
                              >
                                <UserProfileTrigger
                                  userId={entity.accountOwner.id}
                                  className="inline-flex items-center gap-2 hover:opacity-80 min-w-0"
                                >
                                  {entity.accountOwner.avatarUrl ? (
                                    <img
                                      src={entity.accountOwner.avatarUrl}
                                      alt={entity.accountOwner.name}
                                      className="w-6 h-6 rounded-full object-cover shrink-0 bg-zinc-100 dark:bg-zinc-800"
                                    />
                                  ) : (
                                    <div
                                      className={cn(
                                        'w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-medium shrink-0',
                                        getAvatarTone(entity.accountOwner.name || 'U')
                                      )}
                                    >
                                      {getInitials(entity.accountOwner.name || 'U')}
                                    </div>
                                  )}
                                  <span className="text-xs text-zinc-700 dark:text-zinc-300 truncate max-w-[120px]">
                                    {entity.accountOwner.name}
                                  </span>
                                </UserProfileTrigger>
                              </span>
                            ) : (
                              <span className="text-xs text-zinc-400">Unassigned</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="py-3 px-3 w-28">
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                className={cn(
                                  'w-1.5 h-1.5 rounded-full shrink-0',
                                  entity.status === 'VERIFIED' || entity.status === 'ACTIVE'
                                    ? 'bg-emerald-500'
                                    : entity.status === 'PENDING_REVIEW'
                                    ? 'bg-amber-500'
                                    : entity.status === 'FLAGGED'
                                    ? 'bg-rose-500'
                                    : 'bg-zinc-400'
                                )}
                              />
                              <span className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                                {formatStatusLabel(entity.status)}
                              </span>
                            </div>
                          </td>

                          {/* Trailing Quick Actions (Linked Count + Hover Star) */}
                          <td className="py-2.5 pl-2 pr-5 text-right w-20">
                            <div className="inline-flex items-center justify-end gap-2">
                              {linkedTotal > 0 && (
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums"
                                  title={`${relCount} relationship${relCount === 1 ? '' : 's'}${finCount > 0 ? `, ${finCount} financial record${finCount === 1 ? '' : 's'}` : ''}`}
                                >
                                  <Link2 size={12} />
                                  {linkedTotal}
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={(e) => handleToggleStar(e, entity)}
                                className={cn(
                                  'p-1 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-all cursor-pointer',
                                  entity.isStarred
                                    ? 'opacity-100 text-amber-500'
                                    : 'opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-amber-500'
                                )}
                                title={entity.isStarred ? 'Remove star' : 'Star contact'}
                              >
                                <Star
                                  size={14}
                                  className={entity.isStarred ? 'fill-amber-500 text-amber-500' : ''}
                                />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Clean Google Material Pagination Footer */}
            <div className="flex flex-row items-center justify-between border-t border-zinc-200/70 dark:border-zinc-800 gap-2 bg-white dark:bg-zinc-950 shrink-0 select-none h-11 px-5">
              <div className="flex items-center gap-4 min-w-0 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="tabular-nums">
                  {totalCount > 0 ? (page - 1) * pageSize + 1 : 0}–
                  {Math.min(page * pageSize, totalCount)} of {totalCount}
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="hidden sm:inline">Rows per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md px-1.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 outline-none cursor-pointer transition-colors"
                  >
                    {[25, 50, 100].map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={page === 1 || loading}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPage((prev) => Math.max(1, prev - 1));
                  }}
                  title="Previous page"
                  className="flex items-center justify-center h-8 w-8 rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronLeft size={16} />
                </button>

                <div className="flex items-center gap-0.5 mx-0.5">
                  {pageNumbers.map((p, idx) => {
                    if (typeof p === 'string') {
                      return (
                        <span
                          key={`ellipsis-${idx}`}
                          className="text-zinc-400 px-1 text-xs select-none"
                        >
                          ...
                        </span>
                      );
                    }
                    const pageNum = p as number;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPage(pageNum);
                        }}
                        className={cn(
                          'rounded-full font-medium transition-colors cursor-pointer select-none h-7 min-w-[28px] px-2 text-xs tabular-nums',
                          page === pageNum
                            ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        )}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPage((prev) => Math.min(totalPages, prev + 1));
                  }}
                  title="Next page"
                  className="flex items-center justify-center h-8 w-8 rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        ) : viewMode === 'split' ? (
              /* SPLIT-PANE 360° INSPECTOR VIEW */
              <div className="flex-1 flex divide-x divide-zinc-200/70 dark:divide-zinc-800/70 overflow-hidden min-h-0">
                {/* Left Master List */}
                <div className="w-full md:w-2/5 lg:w-96 overflow-y-auto divide-y divide-zinc-200/50 dark:divide-zinc-800/50 custom-scrollbar">
                  {entities.map((entity) => {
                    const isPerson = entity.partyType === 'PERSON';
                    const displayName =
                      entity.displayName ||
                      (isPerson
                        ? `${entity.person?.firstName || ''} ${entity.person?.lastName || ''}`.trim()
                        : entity.organization?.legalName || 'Unnamed');
                    const isSelected = selectedInspectorId === entity.id;

                    return (
                      <div
                        key={entity.id}
                        onClick={() => setSelectedInspectorId(entity.id)}
                        className={cn(
                          'p-3.5 flex items-center gap-3 cursor-pointer transition-colors',
                          isSelected
                            ? 'bg-indigo-50/80 dark:bg-indigo-500/15 border-l-4 border-l-indigo-600'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                        )}
                      >
                        {entity.avatarUrl ? (
                          <img
                            src={entity.avatarUrl}
                            alt={displayName}
                            className="w-9 h-9 rounded-xl object-cover border border-zinc-200 dark:border-zinc-700 shrink-0 bg-white dark:bg-zinc-900"
                          />
                        ) : (
                          <div
                            className={cn(
                              'w-9 h-9 rounded-xl flex items-center justify-center border shrink-0',
                              isPerson
                                ? 'bg-amber-500/10 border-amber-500/20 text-amber-600'
                                : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-600'
                            )}
                          >
                            {isPerson ? <User size={16} /> : <Building2 size={16} />}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                              {displayName}
                            </p>
                            {entity.partyCode && (
                              <span className="text-[9px] font-mono text-zinc-400 shrink-0">
                                {entity.partyCode}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {isPerson
                              ? entity.person?.jobTitle || entity.email || 'Individual'
                              : entity.organization?.industry ||
                                entity.organization?.orgStructureType ||
                                'Organisation'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Right Live 360° Inspector */}
                <div className="hidden md:flex flex-1 flex-col overflow-y-auto p-6 custom-scrollbar bg-zinc-50/30 dark:bg-zinc-950/20">
                  {inspectorLoading || !inspectorData ? (
                    <PageLoader variant="compact" label="Loading profile preview..." className="flex-1" />
                  ) : (
                    <div className="space-y-6">
                      {/* Inspector Header */}
                      <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center gap-4">
                          <EntityAvatarUpload
                            avatarUrl={inspectorData.avatarUrl}
                            partyType={inspectorData.partyType}
                            displayName={inspectorData.displayName}
                            size="md"
                            onChange={async (nextUrl) => {
                              try {
                                const res = await fetch(
                                  `${API_BASE_URL}/api/people-organisations/${inspectorData.id}`,
                                  {
                                    method: 'PATCH',
                                    headers: getHeaders(),
                                    body: JSON.stringify({ avatarUrl: nextUrl }),
                                  }
                                );
                                if (res.ok) {
                                  const updated = await res.json();
                                  setInspectorData(updated);
                                  setEntities((prev) =>
                                    prev.map((e) =>
                                      e.id === inspectorData.id ? { ...e, avatarUrl: nextUrl } : e
                                    )
                                  );
                                  window.dispatchEvent(new CustomEvent('aurora:directory-updated'));
                                  toast.success(
                                    nextUrl ? 'Profile picture updated' : 'Profile picture removed'
                                  );
                                }
                              } catch {
                                toast.error('Failed to update profile picture');
                              }
                            }}
                          />
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                                {inspectorData.displayName}
                              </h2>
                              {inspectorData.partyCode && (
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                                  {inspectorData.partyCode}
                                </span>
                              )}
                              <Badge variant="indigo">{inspectorData.status}</Badge>
                            </div>
                            <p className="text-xs text-zinc-500 mt-1">
                              {inspectorData.partyType === 'PERSON'
                                ? `${inspectorData.person?.jobTitle || 'Individual'}${
                                    inspectorData.primaryOrganization
                                      ? ` at ${inspectorData.primaryOrganization.displayName}`
                                      : ''
                                  }`
                                : `${inspectorData.organization?.orgStructureType || 'Organisation'} • ${
                                    inspectorData.organization?.industry || 'General'
                                  }`}
                            </p>
                          </div>
                        </div>

                        <Button
                          size="sm"
                          onClick={() =>
                            navigate(`/workspace/apps/directory/${inspectorData.id}`)
                          }
                          className="gap-1.5"
                        >
                          <span>Full Profile</span>
                          <ExternalLink size={13} />
                        </Button>
                      </div>

                      {/* Vital Pulse Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Linked items
                          </p>
                          <p className="text-lg font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5 tabular-nums">
                            {inspectorLinked?.counts?.total ||
                              inspectorData.linkedSummary?.totalLinked ||
                              0}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Module records
                          </p>
                          <p className="text-lg font-semibold text-zinc-900 dark:text-white mt-0.5 tabular-nums">
                            {inspectorLinked?.counts?.moduleRecords || 0}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Lifetime revenue
                          </p>
                          <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                            $
                            {Number(
                              inspectorData.financialSnapshot?.lifetimeValue || 0
                            ).toLocaleString()}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Open AR balance
                          </p>
                          <p className="text-lg font-semibold text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                            $
                            {Number(
                              inspectorData.financialSnapshot?.outstandingAR || 0
                            ).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      {/* Anything Linked Preview Stream */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                            <Layers size={14} className="text-indigo-500" />
                            Linked across platform ({inspectorLinked?.items?.length || 0})
                          </h3>
                        </div>
                        <div className="space-y-2">
                          {(inspectorLinked?.items || []).slice(0, 12).map((item: any) => (
                            <div
                              key={item.id}
                              onClick={() => item.url && navigate(item.url)}
                              className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 hover:border-indigo-500/40 flex items-center justify-between gap-3 cursor-pointer transition-all"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-medium">
                                    {formatClassification(item.category || '')}
                                  </span>
                                  <p className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                                    {item.title}
                                  </p>
                                </div>
                                <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                                  {item.subtitle}
                                </p>
                              </div>
                              {item.amount !== undefined && item.amount !== null && (
                                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                                  ${Number(item.amount).toLocaleString()}
                                </span>
                              )}
                            </div>
                          ))}
                          {(!inspectorLinked?.items || inspectorLinked.items.length === 0) && (
                            <p className="text-xs text-zinc-400 py-4">
                              No linked platform records yet.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* CARDS GRID VIEW */
              <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 custom-scrollbar content-start">
                {entities.map((entity) => {
                  const isPerson = entity.partyType === 'PERSON';
                  const displayName =
                    entity.displayName ||
                    (isPerson
                      ? `${entity.person?.firstName || ''} ${entity.person?.lastName || ''}`.trim()
                      : entity.organization?.legalName || 'Unnamed');
                  const avatarSrc = entity.avatarUrl || entity.person?.avatarUrl;

                  return (
                    <div
                      key={entity.id}
                      onClick={() => navigate(`/workspace/apps/directory/${entity.id}`)}
                      className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div onClick={(e) => e.stopPropagation()} className="min-w-0">
                            <PartyProfileTrigger
                              partyId={entity.id}
                              className="flex items-center gap-3 text-left min-w-0"
                            >
                              {avatarSrc ? (
                                <img
                                  src={avatarSrc}
                                  alt={displayName}
                                  className={cn(
                                    'w-10 h-10 object-cover shrink-0 bg-zinc-100 dark:bg-zinc-800',
                                    isPerson ? 'rounded-full' : 'rounded-xl'
                                  )}
                                />
                              ) : isPerson ? (
                                <div
                                  className={cn(
                                    'w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium shrink-0',
                                    getAvatarTone(displayName)
                                  )}
                                >
                                  {getInitials(displayName)}
                                </div>
                              ) : (
                                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                                  <Building2 size={18} />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate hover:text-indigo-600 dark:hover:text-indigo-400">
                                  {displayName}
                                </p>
                                <p className="text-xs text-zinc-500 truncate">
                                  {isPerson
                                    ? entity.person?.jobTitle || entity.person?.primaryOrgName || 'Individual'
                                    : formatOrgStructure(entity.organization?.orgStructureType) ||
                                      entity.organization?.industry ||
                                      'Organisation'}
                                </p>
                              </div>
                            </PartyProfileTrigger>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleToggleStar(e, entity)}
                            className="p-1 rounded-full text-zinc-300 hover:text-amber-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0 cursor-pointer"
                          >
                            <Star
                              size={14}
                              className={entity.isStarred ? 'fill-amber-500 text-amber-500' : ''}
                            />
                          </button>
                        </div>

                        {(entity.email || entity.phone || entity.mobile) && (
                          <div className="space-y-1 text-xs text-zinc-500">
                            {entity.email && (
                              <div className="flex items-center gap-1.5 truncate">
                                <Mail size={12} className="text-zinc-400 shrink-0" />
                                <span className="truncate">{entity.email}</span>
                              </div>
                            )}
                            {(entity.phone || entity.mobile) && (
                              <div className="flex items-center gap-1.5">
                                <Phone size={12} className="text-zinc-400 shrink-0" />
                                <span>{entity.phone || entity.mobile}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1">
                          {(entity.classifications || []).slice(0, 2).map((tag: string) => (
                            <span
                              key={tag}
                              className={cn(
                                'px-2 py-0.5 rounded-full text-[11px] font-medium',
                                CLASSIFICATION_STYLES[tag.toUpperCase()] ||
                                  'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                              )}
                            >
                              {formatClassification(tag)}
                            </span>
                          ))}
                        </div>
                        <span className="text-[11px] font-mono text-zinc-400">
                          {entity.partyCode}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
      </div>

      {/* Create Party Modal */}
      <CreatePartyModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={() => fetchEntities(1, false)}
      />

      {/* Deduplication & Merge Studio Modal */}
      <Modal
        isOpen={isDedupeModalOpen}
        onClose={() => setIsDedupeModalOpen(false)}
        title="Directory Deduplication & Master Entity Merge Studio"
        size="xl"
      >
        <div className="space-y-4 py-2">
          {/* Deduplication Procedure Schedule & Action Bar */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock size={16} className="text-indigo-500 shrink-0" />
                <span className="text-xs font-bold text-zinc-900 dark:text-white">
                  Procedure Frequency:
                </span>
                <select
                  value={dedupeSchedule.frequency}
                  onChange={(e) =>
                    handleUpdateSchedule({
                      frequency: e.target.value as any,
                      enabled: e.target.value !== 'OFF',
                    })
                  }
                  className="bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-1 text-xs font-semibold text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="OFF">Disabled (Manual Only)</option>
                  <option value="HOURLY">Every Hour</option>
                  <option value="EVERY_6_HOURS">Every 6 Hours</option>
                  <option value="DAILY">Daily (at {dedupeSchedule.time || '02:00'})</option>
                  <option value="WEEKLY">Weekly (Sun at {dedupeSchedule.time || '02:00'})</option>
                  <option value="MONTHLY">Monthly (1st of month)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleConfig(!showScheduleConfig)}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                    showScheduleConfig
                      ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-500/10'
                      : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50'
                  )}
                >
                  <Settings2 size={12} />
                  <span>Configure Schedule</span>
                </button>

                <Button
                  size="sm"
                  variant="primary"
                  loading={runningProcedure}
                  onClick={handleRunDedupeProcedure}
                  className="gap-1.5"
                >
                  <Play size={12} className={cn(runningProcedure ? 'hidden' : 'fill-current')} />
                  <span>Run Procedure Now</span>
                </Button>
              </div>
            </div>

            {/* Expandable Configuration Drawer */}
            {showScheduleConfig && (
              <div className="pt-3 border-t border-zinc-200/60 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1">
                    Scheduled Time
                  </label>
                  <input
                    type="time"
                    value={dedupeSchedule.time || '02:00'}
                    onChange={(e) => handleUpdateSchedule({ time: e.target.value })}
                    className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-zinc-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1">
                    Matching Sensitivity
                  </label>
                  <select
                    value={dedupeSchedule.sensitivity || 'BALANCED'}
                    onChange={(e) => handleUpdateSchedule({ sensitivity: e.target.value as any })}
                    className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-zinc-900 dark:text-white cursor-pointer"
                  >
                    <option value="STRICT">Strict (Tax ID & Email Only)</option>
                    <option value="BALANCED">Balanced (+ Phone & Clean Name)</option>
                    <option value="AGGRESSIVE">Aggressive (Phonetic Name Match)</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <label className="flex items-center gap-2 cursor-pointer p-1">
                    <input
                      type="checkbox"
                      checked={dedupeSchedule.autoMergeExact}
                      onChange={(e) => handleUpdateSchedule({ autoMergeExact: e.target.checked })}
                      className="w-3.5 h-3.5 rounded text-indigo-600"
                    />
                    <span className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                      Auto-Merge 98%+ exact matches
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* Run History / Next Run Status Badge */}
            <div className="flex flex-wrap items-center justify-between text-[11px] text-zinc-500 pt-1 border-t border-zinc-200/40 dark:border-zinc-800/40 gap-2">
              <div className="flex items-center gap-3">
                <span>
                  Last Run:{' '}
                  <strong className="text-zinc-700 dark:text-zinc-300">
                    {dedupeSchedule.lastRunAt
                      ? new Date(dedupeSchedule.lastRunAt).toLocaleString()
                      : 'Never run'}
                  </strong>
                </span>
                {dedupeSchedule.lastRunStats && (
                  <span className="text-zinc-400">
                    ({dedupeSchedule.lastRunStats.partiesScanned} scanned,{' '}
                    {dedupeSchedule.lastRunStats.autoMergedCount || 0} merged,{' '}
                    {dedupeSchedule.lastRunStats.clustersFound} flagged)
                  </span>
                )}
              </div>
              {dedupeSchedule.nextRunAt && dedupeSchedule.frequency !== 'OFF' && (
                <span>
                  Next Run:{' '}
                  <strong className="text-indigo-600 dark:text-indigo-400">
                    {new Date(dedupeSchedule.nextRunAt).toLocaleString()}
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-indigo-500/5 border border-indigo-500/20 flex items-start gap-3">
            <GitMerge size={18} className="text-indigo-500 shrink-0 mt-0.5" />
            <div className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <strong className="text-zinc-900 dark:text-white">
                Transactional Entity Survivorship:
              </strong>{' '}
              Merging a duplicate cluster preserves your chosen Master Entity and automatically re-links all Dynamic Module lookup fields, Relationships, Invoices, Bills, POS Orders, Payments, Universal Notes, Reminders, and Documents.
            </div>
          </div>

          {loadingDuplicates ? (
            <PageLoader variant="compact" label="Scanning directory for email, tax ID, phone, and fuzzy name collisions..." className="py-16" />
          ) : duplicateClusters.length === 0 ? (
            <div className="py-16 text-center space-y-3 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl">
              <CheckCircle2 size={36} className="mx-auto text-emerald-500" />
              <h4 className="text-sm font-bold text-zinc-900 dark:text-white">
                Zero Duplicate Clusters Detected
              </h4>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                All People and Organisations in your tenant directory have unique identity signatures.
              </p>
            </div>
          ) : (
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
              {duplicateClusters.map((cluster) => {
                const masterId =
                  selectedMasterByCluster[cluster.id] || cluster.parties?.[0]?.id;
                return (
                  <div
                    key={cluster.id}
                    className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle size={15} className="text-amber-500" />
                        <span className="text-xs font-bold text-zinc-900 dark:text-white">
                          Match Reason: {cluster.reason}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-[10px]">
                          {cluster.matchValue}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        loading={mergingClusterId === cluster.id}
                        onClick={() => handleMergeCluster(cluster)}
                        className="gap-1.5"
                      >
                        <GitMerge size={13} />
                        Merge into Selected Master
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {(cluster.parties || []).map((p: any) => {
                        const isMaster = p.id === masterId;
                        return (
                          <div
                            key={p.id}
                            onClick={() =>
                              setSelectedMasterByCluster((prev) => ({
                                ...prev,
                                [cluster.id]: p.id,
                              }))
                            }
                            className={cn(
                              'p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3',
                              isMaster
                                ? 'bg-white dark:bg-zinc-900 border-indigo-500 ring-2 ring-indigo-500/20'
                                : 'bg-white/60 dark:bg-zinc-900/40 border-zinc-200 dark:border-zinc-800 opacity-80'
                            )}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                                  {p.displayName}
                                </span>
                                <span className="text-[9px] font-mono text-zinc-400">
                                  {p.partyCode}
                                </span>
                              </div>
                              <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                                {p.email || 'No email'} • {p.phone || 'No phone'} • Created{' '}
                                {new Date(p.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded text-[9px] font-black uppercase shrink-0',
                                isMaster
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                              )}
                            >
                              {isMaster ? 'Master (Keep)' : 'Duplicate (Merge)'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

const FilterGroup = ({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) => (
  <div className="space-y-2">
    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={cn(
            'px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer',
            value === opt.id
              ? 'bg-indigo-600 text-white'
              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  </div>
);
