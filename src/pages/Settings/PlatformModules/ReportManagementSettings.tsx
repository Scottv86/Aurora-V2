import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  BarChart3,
  Plus,
  Trash2,
  Eye,
  BarChart,
  LineChart,
  PieChart,
  Layers,
  Table,
  Activity,
  TrendingUp,
  Printer,
  Search,
  Layout,
  X,
  Copy,
  Download,
  Sparkles,
  Undo2,
  Redo2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Link2,
  RefreshCw,
  AlertCircle,
  MoreHorizontal,
  Share2,
  Database,
  Filter,
  SlidersHorizontal,
  Calculator,
  Calendar,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';

import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { useBrandKits } from '../../../hooks/useBrandKits';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { API_BASE_URL } from '../../../config';
import { cn } from '../../../lib/utils';
import { validateReportFormula } from '../../../lib/safeReportFormula';
import { TrashService } from '../../../services/trashService';

import { Button } from '../../../components/UI/Primitives';
import { PageHeader } from '../../../components/UI/PageHeader';
import { EmptyState } from '../../../components/UI/EmptyState';
import { DeleteConfirmationModal } from '../../../components/Common/DeleteConfirmationModal';
import { UnsavedChangesModal } from '../../../components/Common/UnsavedChangesModal';
import { BuilderOverlayShell } from '../../../components/Builders/Common/BuilderOverlayShell';
import { BuilderTopBar } from '../../../components/Builders/Common/BuilderTopBar';
import {
  BuilderLibraryGrid,
  BuilderLibraryCard,
  BuilderLibraryLoader,
} from '../../../components/Builders/Common/BuilderLibraryCard';
import { StudioAccessGuard } from '../../../components/Builders/Common/StudioAccessGuard';
import { StudioAICopilotDrawer } from '../../../components/Builders/Common/StudioAICopilotDrawer';
import {
  DependencyDrawer,
  DependencyItem,
} from '../../../components/Builders/Common/DependencyDrawer';
import { ShareEmbedModal } from '../../../components/Builders/Common/ShareEmbedModal';
import {
  StudioArtifactDetailsModal,
  StudioArtifactDetailsValues,
} from '../../../components/Builders/Common/StudioArtifactDetailsModal';
import { GlobalMetricConfigPanel } from '../../../components/UI/GlobalMetricConfigPanel';
import { NewReportModal } from '../../../components/Modals/NewReportModal';
import { EmbedReportInPageModal } from '../../../components/Modals/EmbedReportInPageModal';
import {
  ReportRenderer,
  DEFAULT_CHART_PALETTE,
  DATE_RANGE_PRESETS,
  humanizeFieldName,
} from '../../../components/Builders/ReportBuilder/ReportRenderer';

import type {
  Report,
  ReportConfig,
  ReportWidget,
  ReportWidgetType,
  ReportAggregateType,
  ReportNumberFormat,
  ReportSortOrder,
  ReportDateRangeConfig,
  ReportDateRangePreset,
  ReportExecutionResult,
  TableRelationship,
  CalculatedField,
} from '../../../types/report';

export type {
  Report,
  ReportConfig,
  ReportWidget,
  TableRelationship,
  CalculatedField,
};

// Real, non-simulated Aurora Report Templates
export const REPORT_TEMPLATES: Array<{
  id: string;
  name: string;
  description: string;
  config: ReportConfig;
}> = [
  {
    id: 'workforce_overview',
    name: 'Workforce & Team Overview',
    description: 'Track active staff headcount, role distribution, and licence types across your workspace.',
    config: {
      dataSource: { type: 'local', tables: ['tenant_members'] },
      slicers: ['status', 'licence_type'],
      widgets: [
        {
          id: 'wf-kpi-1',
          type: 'kpi',
          title: 'Total Staff',
          w: 4,
          h: 4,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#4f46e5', numberFormat: 'number' },
        },
        {
          id: 'wf-pie-1',
          type: 'pie',
          title: 'Staff by Role',
          w: 8,
          h: 6,
          properties: { xAxisKey: 'role_name', yAxisKey: 'id', aggregate: 'count', showLegend: true, showTooltip: true },
        },
        {
          id: 'wf-table-1',
          type: 'table',
          title: 'Headcount by Department',
          w: 12,
          h: 6,
          properties: { xAxisKey: 'department', yAxisKey: 'id', aggregate: 'count', sortOrder: 'value_desc' },
        },
      ],
    },
  },
  {
    id: 'people_orgs_directory',
    name: 'People & Organisations Summary',
    description: 'View contacts and organisations broken down by type, status, and country.',
    config: {
      dataSource: { type: 'local', tables: ['parties'] },
      slicers: ['party_type', 'status'],
      widgets: [
        {
          id: 'po-kpi-1',
          type: 'kpi',
          title: 'Total Directory Records',
          w: 4,
          h: 4,
          properties: { xAxisKey: 'party_type', yAxisKey: 'id', aggregate: 'count', color: '#10b981', numberFormat: 'compact' },
        },
        {
          id: 'po-bar-1',
          type: 'bar',
          title: 'People & Organisations by Type',
          w: 8,
          h: 6,
          properties: { xAxisKey: 'party_type', yAxisKey: 'id', aggregate: 'count', color: '#0ea5e9', showGridlines: true, sortOrder: 'value_desc' },
        },
      ],
    },
  },
  {
    id: 'service_desk_performance',
    name: 'Service Desk Performance',
    description: 'Monitor support interactions by channel, SLA status, and customer satisfaction.',
    config: {
      dataSource: { type: 'local', tables: ['service_desk_sessions'] },
      slicers: ['channel_type', 'sla_status'],
      dateRange: { field: 'created_at', preset: '30d' },
      widgets: [
        {
          id: 'sd-kpi-1',
          type: 'kpi',
          title: 'Total Interactions',
          w: 4,
          h: 4,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#4f46e5' },
        },
        {
          id: 'sd-kpi-2',
          type: 'kpi',
          title: 'Average CSAT Score',
          w: 4,
          h: 4,
          properties: { xAxisKey: 'status', yAxisKey: 'csat_score', aggregate: 'avg', color: '#10b981' },
        },
        {
          id: 'sd-bar-1',
          type: 'bar',
          title: 'Interactions by Channel',
          w: 12,
          h: 6,
          properties: { xAxisKey: 'channel_type', yAxisKey: 'id', aggregate: 'count', color: '#4f46e5', sortOrder: 'value_desc', showGridlines: true },
        },
      ],
    },
  },
  {
    id: 'automation_health',
    name: 'Automation Run Health',
    description: 'Audit automated workflow executions and monitor success vs. failure counts.',
    config: {
      dataSource: { type: 'local', tables: ['automation_runs'] },
      slicers: ['status'],
      dateRange: { field: 'started_at', preset: '30d' },
      widgets: [
        {
          id: 'auto-kpi-1',
          type: 'kpi',
          title: 'Total Runs',
          w: 4,
          h: 4,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#f59e0b' },
        },
        {
          id: 'auto-bar-1',
          type: 'bar',
          title: 'Runs by Status',
          w: 8,
          h: 6,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#8b5cf6', showGridlines: true },
        },
      ],
    },
  },
  {
    id: 'records_activity',
    name: 'Module Records Overview',
    description: 'High-level count and status breakdown across all records in your workspace.',
    config: {
      dataSource: { type: 'local', tables: ['records'] },
      slicers: ['status'],
      dateRange: { field: 'created_at', preset: '30d' },
      widgets: [
        {
          id: 'rec-kpi-1',
          type: 'kpi',
          title: 'Total Records',
          w: 4,
          h: 4,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#4f46e5' },
        },
        {
          id: 'rec-bar-1',
          type: 'bar',
          title: 'Records by Status',
          w: 8,
          h: 6,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#4f46e5', sortOrder: 'value_desc', showGridlines: true },
        },
      ],
    },
  },
];

const PLATFORM_DATA_SOURCES: Array<{ id: string; label: string; group: string }> = [
  { id: 'records', label: 'All Module Records', group: 'Workspace' },
  { id: 'parties', label: 'People & Organisations', group: 'Workspace' },
  { id: 'tenant_members', label: 'Staff & Workforce', group: 'Workspace' },
  { id: 'teams', label: 'Teams', group: 'Workspace' },
  { id: 'service_desk_sessions', label: 'Service Desk Interactions', group: 'Operations' },
  { id: 'service_desk_wrap_ups', label: 'Service Desk Wrap-Ups', group: 'Operations' },
  { id: 'automations', label: 'Automations', group: 'Operations' },
  { id: 'automation_runs', label: 'Automation Runs', group: 'Operations' },
  { id: 'catalog_items', label: 'Pricing Catalog', group: 'Finance' },
  { id: 'invoices', label: 'Invoices', group: 'Finance' },
  { id: 'audit_logs', label: 'Audit Logs', group: 'Governance' },
];

const VISUAL_TYPES: Array<{
  type: ReportWidgetType;
  label: string;
  description: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  defaultW: number;
  defaultH: number;
}> = [
  { type: 'kpi', label: 'KPI Card', description: 'Single headline number', icon: TrendingUp, defaultW: 4, defaultH: 4 },
  { type: 'bar', label: 'Bar Chart', description: 'Compare categories', icon: BarChart, defaultW: 6, defaultH: 6 },
  { type: 'line', label: 'Line Chart', description: 'Show trends over time', icon: LineChart, defaultW: 6, defaultH: 6 },
  { type: 'area', label: 'Area Chart', description: 'Volume trends', icon: Activity, defaultW: 6, defaultH: 6 },
  { type: 'pie', label: 'Donut Chart', description: 'Share of total', icon: PieChart, defaultW: 6, defaultH: 6 },
  { type: 'table', label: 'Summary Table', description: 'Grouped breakdown rows', icon: Table, defaultW: 12, defaultH: 6 },
  { type: 'global_metric', label: 'Global Metric', description: 'Governed KPI widget', icon: Layers, defaultW: 4, defaultH: 4 },
];

export interface ReportManagementSettingsProps {
  /** In-context Solution Studio draft mode */
  draftMode?: boolean;
  initialDraftReport?: Partial<Report> & { config?: ReportConfig };
  onSaveDraft?: (draft: { name: string; description: string; config: ReportConfig }) => void | Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  /** Optional deep-link report ID */
  initialReportId?: string;
  /** True when rendered inside an existing modal shell */
  embeddedInModal?: boolean;
}

function normalizeDraftReport(raw?: Partial<Report> & { config?: any }): Report {
  const rawCfg = raw?.config || {};
  const sourceModuleId = rawCfg.sourceModuleId || (raw as any)?.sourceModuleId;
  const fallbackTables =
    Array.isArray(rawCfg.dataSource?.tables) && rawCfg.dataSource.tables.length > 0
      ? rawCfg.dataSource.tables
      : sourceModuleId
        ? [`module:${sourceModuleId}`]
        : ['records'];

  // Upgrade legacy 4-field Solution Studio draft scaffolds if present
  let widgets: ReportWidget[] = Array.isArray(rawCfg.widgets) ? rawCfg.widgets : [];
  if (widgets.length === 0 && (raw as any)?.chartType) {
    widgets = [
      {
        id: `w-${Date.now()}`,
        type: ((raw as any).chartType || 'bar') as ReportWidgetType,
        title: raw?.name || 'Summary Chart',
        w: 12,
        h: 6,
        properties: {
          xAxisKey: (raw as any).groupBy || 'status',
          yAxisKey: 'id',
          aggregate: 'count',
          color: DEFAULT_CHART_PALETTE[0],
          showGridlines: true,
          showLegend: true,
          showTooltip: true,
        },
      },
    ];
  }

  return {
    id: raw?.id || `draft_${Date.now()}`,
    tenantId: raw?.tenantId || '',
    name: raw?.name || 'Untitled Report',
    description: raw?.description || '',
    status: raw?.status === 'Published' ? 'Published' : 'Draft',
    createdAt: raw?.createdAt || new Date().toISOString(),
    updatedAt: raw?.updatedAt || new Date().toISOString(),
    createdBy: raw?.createdBy || '',
    config: {
      dataSource: {
        type: rawCfg.dataSource?.type || 'local',
        tables: fallbackTables,
        queryId: rawCfg.dataSource?.queryId,
        querySql: rawCfg.dataSource?.querySql,
        connectorId: rawCfg.dataSource?.connectorId,
        connectorEndpoint: rawCfg.dataSource?.connectorEndpoint,
        relationships: Array.isArray(rawCfg.dataSource?.relationships)
          ? rawCfg.dataSource.relationships
          : [],
      },
      widgets,
      slicers: Array.isArray(rawCfg.slicers) ? rawCfg.slicers : [],
      dateRange: rawCfg.dateRange,
      calculatedFields: Array.isArray(rawCfg.calculatedFields) ? rawCfg.calculatedFields : [],
      sourceModuleId,
    },
  };
}

export const ReportManagementSettings: React.FC<ReportManagementSettingsProps> = ({
  draftMode = false,
  initialDraftReport,
  onSaveDraft,
  onDirtyChange,
  initialReportId,
  embeddedInModal = false,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { tenant, modules } = usePlatform();
  const { session } = useAuth();
  const { defaultBrandKit } = useBrandKits();

  const brandChartColors = useMemo(() => {
    const palette = defaultBrandKit?.colors?.chartPalette;
    return Array.isArray(palette) && palette.length > 0 ? palette : DEFAULT_CHART_PALETTE;
  }, [defaultBrandKit]);

  const getAuthHeaders = useCallback(() => {
    const token = session?.access_token || (import.meta as any).env.VITE_DEV_TOKEN || '';
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-tenant-id': tenant?.id || '',
    };
  }, [session?.access_token, tenant?.id]);

  // Library state
  const [reports, setReports] = useState<Report[]>([]);
  const [loadingReports, setLoadingReports] = useState(!draftMode);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFTS'>('ALL');

  // Active editor state
  const [viewMode, setViewMode] = useState<'LIST' | 'BUILDER'>(draftMode ? 'BUILDER' : 'LIST');
  const [currentReport, setCurrentReport] = useState<Report | null>(() =>
    draftMode ? normalizeDraftReport(initialDraftReport) : null
  );
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [saving, setSaving] = useState(false);

  // Undo / Redo history for ReportConfig
  const [historyPast, setHistoryPast] = useState<ReportConfig[]>([]);
  const [historyFuture, setHistoryFuture] = useState<ReportConfig[]>([]);

  // Panel state (aligned to Module Studio proportions)
  const [leftTab, setLeftTab] = useState<'data' | 'visuals' | 'filters'>('data');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [overflowMenuOpen, setOverflowMenuOpen] = useState(false);

  // Live execution state (server-side)
  const [executionResult, setExecutionResult] = useState<ReportExecutionResult | null>(null);
  const [executing, setExecuting] = useState(false);
  const [executeError, setExecuteError] = useState<string | null>(null);
  const [activeFilters, setActiveFilters] = useState<Record<string, string>>({});
  const [activeDateRange, setActiveDateRange] = useState<ReportDateRangeConfig | undefined>(undefined);

  // Real Aurora metadata lists (Saved Queries & Connectors — ZERO mocks!)
  const [savedQueries, setSavedQueries] = useState<Array<{ id: string; name: string; description?: string; sql?: string }>>([]);
  const [connectors, setConnectors] = useState<Array<{ id: string; name: string; isActive?: boolean }>>([]);

  // Modals & Drawers
  const [newReportModalOpen, setNewReportModalOpen] = useState(false);
  const [generatingAI, setGeneratingAI] = useState(false);
  const [embedModalReport, setEmbedModalReport] = useState<Report | null>(null);
  const [shareModalReport, setShareModalReport] = useState<Report | null>(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);

  // Where Used / Dependencies + Impact-Aware Delete
  const [dependencyDrawerReport, setDependencyDrawerReport] = useState<Report | null>(null);
  const [dependencyItems, setDependencyItems] = useState<DependencyItem[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Report | null>(null);
  const [deleteDependencies, setDeleteDependencies] = useState<DependencyItem[]>([]);
  const [deleting, setDeleting] = useState(false);

  // Calculated Field Form
  const [newCalcName, setNewCalcName] = useState('');
  const [newCalcFormula, setNewCalcFormula] = useState('');
  const [calcFormulaError, setCalcFormulaError] = useState<string | null>(null);

  // Related Data (Join) Form
  const [addingJoin, setAddingJoin] = useState(false);
  const [newJoinTable, setNewJoinTable] = useState('parties');
  const [newJoinPrimaryKey, setNewJoinPrimaryKey] = useState('id');
  const [newJoinForeignKey, setNewJoinForeignKey] = useState('id');
  const [newJoinType, setNewJoinType] = useState<'left' | 'inner'>('left');

  // Dirty tracking
  const baselineSnapshotRef = useRef<string>('');
  const serializedCurrent = useMemo(() => {
    if (!currentReport) return '';
    return JSON.stringify({
      name: currentReport.name,
      description: currentReport.description,
      config: currentReport.config,
    });
  }, [currentReport]);

  const isDirty = Boolean(currentReport && baselineSnapshotRef.current && serializedCurrent !== baselineSnapshotRef.current);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Custom modules list (excluding Workspace Pages & global/triage)
  const customModules = useMemo(
    () =>
      (modules || []).filter(
        (m: any) => m.type !== 'PAGE' && !m.isGlobal && !m.isIntakeTriage
      ),
    [modules]
  );

  // Fetch saved reports
  const fetchReports = useCallback(async () => {
    if (draftMode || !tenant?.id) return;
    setLoadingReports(true);
    setReportsError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/reports`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to load reports (HTTP ${res.status})`);
      }
      const data = await res.json();
      setReports(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setReportsError(err.message || 'Could not load reports.');
    } finally {
      setLoadingReports(false);
    }
  }, [draftMode, tenant?.id, getAuthHeaders]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Fetch Saved Queries & Active Connectors when entering Builder
  useEffect(() => {
    if (viewMode !== 'BUILDER' || !tenant?.id) return;
    const headers = getAuthHeaders();

    fetch(`${API_BASE_URL}/api/saved-queries`, { headers })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((d) => setSavedQueries(Array.isArray(d) ? d : d?.queries || []))
      .catch(() => setSavedQueries([]));

    fetch(`${API_BASE_URL}/api/connectors`, { headers })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((d) => {
        const list = Array.isArray(d) ? d : d?.connectors || [];
        setConnectors(list.filter((c: any) => c.isActive !== false));
      })
      .catch(() => setConnectors([]));
  }, [viewMode, tenant?.id, getAuthHeaders]);

  // Open a report in Builder
  const openReportInBuilder = useCallback((report: Report) => {
    const normalized = normalizeDraftReport(report);
    setCurrentReport(normalized);
    setSelectedWidgetId(normalized.config.widgets[0]?.id || null);
    setActiveFilters({});
    setActiveDateRange(normalized.config.dateRange);
    setHistoryPast([]);
    setHistoryFuture([]);
    setPreviewMode(false);
    setExecuteError(null);
    baselineSnapshotRef.current = JSON.stringify({
      name: normalized.name,
      description: normalized.description,
      config: normalized.config,
    });
    setViewMode('BUILDER');
  }, []);

  // Initialize baseline for draftMode
  useEffect(() => {
    if (draftMode && currentReport && !baselineSnapshotRef.current) {
      baselineSnapshotRef.current = JSON.stringify({
        name: currentReport.name,
        description: currentReport.description,
        config: currentReport.config,
      });
    }
  }, [draftMode, currentReport]);

  // Deep-link by URL query param (?reportId=...) or initialReportId prop
  useEffect(() => {
    if (draftMode || loadingReports || reports.length === 0) return;
    const params = new URLSearchParams(location.search);
    const targetId = initialReportId || params.get('reportId');
    if (targetId && viewMode === 'LIST') {
      const found = reports.find((r) => r.id === targetId);
      if (found) openReportInBuilder(found);
    }
  }, [draftMode, loadingReports, reports, initialReportId, location.search, viewMode, openReportInBuilder]);

  // Handle handoff from Enterprise Search / Query Explorer
  useEffect(() => {
    const st = location.state as any;
    if (st?.fromSearch && st?.sql && viewMode === 'LIST') {
      const draft = normalizeDraftReport({
        id: `draft_${Date.now()}`,
        name: st.reportTitle || `${st.searchName || 'Search'} Report`,
        description: `Built from saved query "${st.searchName || 'Search'}".`,
        config: {
          dataSource: {
            type: 'saved_query',
            queryId: st.queryId,
            querySql: st.sql,
            tables: [],
          },
          widgets: [
            {
              id: `w-${Date.now()}`,
              type: 'table',
              title: 'Query Results Breakdown',
              w: 12,
              h: 6,
              properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count' },
            },
          ],
        },
      });
      openReportInBuilder(draft);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate, viewMode, openReportInBuilder]);

  // Server-side Report Execution (debounced)
  const executeCurrentReport = useCallback(async () => {
    if (!currentReport || !tenant?.id) return;
    setExecuting(true);
    setExecuteError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/reports/execute`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          config: currentReport.config,
          filters: activeFilters,
          dateRange: activeDateRange || currentReport.config.dateRange,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to run report (HTTP ${res.status})`);
      }
      const data: ReportExecutionResult = await res.json();
      setExecutionResult(data);
    } catch (err: any) {
      setExecuteError(err.message || 'Could not load report data.');
    } finally {
      setExecuting(false);
    }
  }, [currentReport, tenant?.id, getAuthHeaders, activeFilters, activeDateRange]);

  const configKey = useMemo(() => JSON.stringify(currentReport?.config || {}), [currentReport?.config]);
  const filtersKey = useMemo(() => JSON.stringify(activeFilters), [activeFilters]);
  const dateRangeKey = useMemo(() => JSON.stringify(activeDateRange || null), [activeDateRange]);

  useEffect(() => {
    if (viewMode !== 'BUILDER' || !currentReport) return;
    const timer = setTimeout(() => {
      executeCurrentReport();
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, configKey, filtersKey, dateRangeKey]);

  // Helper to mutate ReportConfig with Undo/Redo
  const updateConfig = useCallback((updater: (prev: ReportConfig) => ReportConfig) => {
    setCurrentReport((prev) => {
      if (!prev) return prev;
      const nextCfg = updater(prev.config);
      setHistoryPast((h) => [...h.slice(-24), prev.config]);
      setHistoryFuture([]);
      return { ...prev, config: nextCfg };
    });
  }, []);

  const handleUndo = useCallback(() => {
    setCurrentReport((prev) => {
      if (!prev || historyPast.length === 0) return prev;
      const previous = historyPast[historyPast.length - 1];
      setHistoryPast((h) => h.slice(0, -1));
      setHistoryFuture((f) => [prev.config, ...f]);
      return { ...prev, config: previous };
    });
  }, [historyPast]);

  const handleRedo = useCallback(() => {
    setCurrentReport((prev) => {
      if (!prev || historyFuture.length === 0) return prev;
      const next = historyFuture[0];
      setHistoryFuture((f) => f.slice(1));
      setHistoryPast((h) => [...h, prev.config]);
      return { ...prev, config: next };
    });
  }, [historyFuture]);

  // Listen for Unified AI Assistant 1-click "Apply to Report Studio" events
  useEffect(() => {
    const onApplyAI = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      if (!detail || viewMode !== 'BUILDER') return;
      setCurrentReport((prev) => {
        if (!prev) return prev;
        setHistoryPast((h) => [...h.slice(-24), prev.config]);
        setHistoryFuture([]);
        const nextCfg: ReportConfig = { ...prev.config };
        if (detail.dataSource) {
          nextCfg.dataSource = { ...nextCfg.dataSource, ...detail.dataSource };
        }
        if (Array.isArray(detail.replaceWidgets)) {
          nextCfg.widgets = detail.replaceWidgets;
        } else if (Array.isArray(detail.addWidgets)) {
          nextCfg.widgets = [...nextCfg.widgets, ...detail.addWidgets];
        }
        if (Array.isArray(detail.slicers)) {
          nextCfg.slicers = detail.slicers;
        }
        if (detail.dateRange) {
          nextCfg.dateRange = detail.dateRange;
          setActiveDateRange(detail.dateRange);
        }
        if (Array.isArray(detail.calculatedFields)) {
          nextCfg.calculatedFields = detail.calculatedFields;
        }
        return {
          ...prev,
          name: detail.name || prev.name,
          description: detail.description !== undefined ? detail.description : prev.description,
          config: nextCfg,
        };
      });
      toast.success(detail.summary || 'Applied Aurora AI changes to report');
    };

    window.addEventListener('aurora:apply_report_changes', onApplyAI);
    return () => window.removeEventListener('aurora:apply_report_changes', onApplyAI);
  }, [viewMode]);

  // Save report (Draft or Published)
  const saveReport = useCallback(
    async (
      statusOverride?: 'Draft' | 'Published',
      nameOverride?: { name: string; description: string }
    ): Promise<Report | null> => {
      if (!currentReport) return null;

      const finalName = (nameOverride?.name ?? currentReport.name).trim();
      const finalDescription = nameOverride?.description ?? currentReport.description;

      if (!finalName || /^untitled report$/i.test(finalName)) {
        if (!nameOverride && !draftMode) {
          setDetailsModalOpen(true);
          return null;
        }
      }

      if (draftMode) {
        setSaving(true);
        try {
          await onSaveDraft?.({
            name: finalName || 'Untitled Report',
            description: finalDescription,
            config: currentReport.config,
          });
          baselineSnapshotRef.current = JSON.stringify({
            name: finalName || 'Untitled Report',
            description: finalDescription,
            config: currentReport.config,
          });
          toast.success('Report draft updated');
          return currentReport;
        } finally {
          setSaving(false);
        }
      }

      setSaving(true);
      try {
        const isNew = String(currentReport.id).startsWith('draft_');
        const nextStatus = statusOverride || currentReport.status || 'Draft';
        const url = isNew
          ? `${API_BASE_URL}/api/reports`
          : `${API_BASE_URL}/api/reports/${currentReport.id}`;
        const res = await fetch(url, {
          method: isNew ? 'POST' : 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            name: finalName || 'Untitled Report',
            description: finalDescription,
            config: currentReport.config,
            status: nextStatus,
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Failed to save report');
        }
        const saved: Report = await res.json();
        setCurrentReport(saved);
        baselineSnapshotRef.current = JSON.stringify({
          name: saved.name,
          description: saved.description,
          config: saved.config,
        });
        setReports((prev) =>
          isNew ? [saved, ...prev] : prev.map((r) => (r.id === saved.id ? saved : r))
        );
        toast.success(
          nextStatus === 'Published' && statusOverride === 'Published'
            ? 'Report published'
            : 'Report saved'
        );
        return saved;
      } catch (err: any) {
        toast.error(err.message || 'Could not save report');
        return null;
      } finally {
        setSaving(false);
      }
    },
    [currentReport, draftMode, onSaveDraft, getAuthHeaders]
  );

  // Lifecycle hook (only for real saved reports)
  const lifecycle = useStudioLifecycle({
    studioType: 'report',
    artifactId:
      !draftMode && currentReport && !String(currentReport.id).startsWith('draft_')
        ? currentReport.id
        : undefined,
    artifactName: currentReport?.name || 'Report',
    getSnapshot: () => ({
      name: currentReport?.name,
      description: currentReport?.description,
      config: currentReport?.config,
    }),
    onPersistDraft: async () => {
      const saved = await saveReport('Published');
      return saved?.id;
    },
    onApplySnapshot: (snap: any) => {
      if (!snap?.config) return;
      updateConfig(() => snap.config);
      toast.success('Restored version into working draft');
    },
  });

  // Create new report flows
  const handleSelectBlank = () => {
    setNewReportModalOpen(false);
    openReportInBuilder(
      normalizeDraftReport({
        id: `draft_${Date.now()}`,
        name: 'Untitled Report',
        description: '',
        config: {
          dataSource: { type: 'local', tables: ['records'] },
          widgets: [],
          slicers: [],
        },
      })
    );
  };

  const handleSelectTemplate = (tpl: { id: string; name: string; description: string; config: any }) => {
    setNewReportModalOpen(false);
    openReportInBuilder(
      normalizeDraftReport({
        id: `draft_${Date.now()}`,
        name: tpl.name,
        description: tpl.description,
        config: JSON.parse(JSON.stringify(tpl.config)),
      })
    );
  };

  const handleGenerateAI = async (prompt: string) => {
    if (!prompt.trim() || !tenant?.id) return;
    setGeneratingAI(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/reports/ai-builder`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ prompt }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Aurora AI could not build this report');
      }
      const generated = await res.json();
      setNewReportModalOpen(false);
      openReportInBuilder(
        normalizeDraftReport({
          id: `draft_${Date.now()}`,
          name: generated.name || 'AI Generated Report',
          description: generated.description || '',
          config: generated.config,
        })
      );
      toast.success('Report generated by Aurora AI');
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate report');
    } finally {
      setGeneratingAI(false);
    }
  };

  // Duplicate report
  const handleDuplicateReport = async (report: Report) => {
    if (String(report.id).startsWith('draft_')) {
      toast.error('Save this report before duplicating it.');
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/reports/${report.id}/duplicate`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ name: `${report.name} (Copy)` }),
      });
      if (!res.ok) throw new Error('Could not duplicate report');
      const clone: Report = await res.json();
      setReports((prev) => [clone, ...prev]);
      toast.success(`Duplicated "${report.name}"`);
    } catch (err: any) {
      toast.error(err.message || 'Could not duplicate report');
    }
  };

  // Fetch Where Used dependencies
  const fetchDependenciesForReport = async (report: Report): Promise<DependencyItem[]> => {
    if (String(report.id).startsWith('draft_')) return [];
    try {
      const res = await fetch(`${API_BASE_URL}/api/reports/${report.id}/dependencies`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return (data.dependencies || []).map((d: any) => ({
        id: d.id,
        name: d.name,
        type: d.type,
        url: d.route,
      }));
    } catch {
      return [];
    }
  };

  const handleOpenWhereUsed = async (report: Report) => {
    const deps = await fetchDependenciesForReport(report);
    setDependencyItems(deps);
    setDependencyDrawerReport(report);
  };

  const handleRequestDelete = async (report: Report) => {
    const deps = await fetchDependenciesForReport(report);
    setDeleteDependencies(deps);
    setDeleteTarget(report);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await TrashService.softDelete({
        tenantId: tenant?.id || '',
        token: session?.access_token || (import.meta as any).env.VITE_DEV_TOKEN,
        itemType: 'REPORT',
        itemId: deleteTarget.id,
        title: deleteTarget.name,
        subtitle: deleteTarget.description || 'Report',
        payload: deleteTarget,
      }).catch(() => {});

      const res = await fetch(`${API_BASE_URL}/api/reports/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to delete report');
      }
      setReports((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      if (currentReport?.id === deleteTarget.id) {
        setCurrentReport(null);
        setViewMode('LIST');
      }
      toast.success(`Deleted "${deleteTarget.name}"`);
      setDeleteTarget(null);
    } catch (err: any) {
      toast.error(err.message || 'Could not delete report');
    } finally {
      setDeleting(false);
    }
  };

  // Export full report (CSV or JSON)
  const handleExportReport = async (format: 'csv' | 'json') => {
    if (!currentReport) return;
    if (String(currentReport.id).startsWith('draft_')) {
      toast.error('Please save your report before exporting.');
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/reports/${currentReport.id}/export`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          format,
          filters: activeFilters,
          dateRange: activeDateRange || currentReport.config.dateRange,
        }),
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const slug = currentReport.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'report';
      a.download = `${slug}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${format.toUpperCase()}`);
    } catch (err: any) {
      toast.error(err.message || 'Could not export report');
    }
  };

  // Widget actions
  const availableFields = useMemo(() => {
    const fromExec = executionResult?.fields || [];
    if (fromExec.length > 0) return fromExec;
    return [
      { name: 'status', label: 'Status', type: 'string' },
      { name: 'id', label: 'ID', type: 'string' },
      { name: 'created_at', label: 'Created Date', type: 'date' },
    ];
  }, [executionResult?.fields]);

  const handleAddWidget = (type: ReportWidgetType) => {
    const meta = VISUAL_TYPES.find((v) => v.type === type);
    const defaultX = availableFields.find((f) => f.type === 'string')?.name || availableFields[0]?.name || 'status';
    const defaultY = availableFields.find((f) => f.type === 'number')?.name || 'id';
    const nextColor = brandChartColors[(currentReport?.config.widgets.length || 0) % brandChartColors.length];

    const newWidget: ReportWidget = {
      id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      title: meta?.label || 'New Visual',
      w: meta?.defaultW || 6,
      h: meta?.defaultH || 6,
      properties: {
        xAxisKey: defaultX,
        yAxisKey: defaultY,
        aggregate: defaultY === 'id' ? 'count' : 'sum',
        color: nextColor,
        showGridlines: true,
        showLegend: type === 'pie' || type === 'line',
        showTooltip: true,
        numberFormat: 'number',
        sortOrder: 'value_desc',
      },
    };
    updateConfig((prev) => ({ ...prev, widgets: [...prev.widgets, newWidget] }));
    setSelectedWidgetId(newWidget.id);
    setRightOpen(true);
  };

  const handleDuplicateWidget = (widgetId: string) => {
    const target = currentReport?.config.widgets.find((w) => w.id === widgetId);
    if (!target) return;
    const copy: ReportWidget = {
      ...JSON.parse(JSON.stringify(target)),
      id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${target.title} (Copy)`,
      x: undefined,
      y: undefined,
    };
    updateConfig((prev) => ({ ...prev, widgets: [...prev.widgets, copy] }));
    setSelectedWidgetId(copy.id);
  };

  const handleDeleteWidget = (widgetId: string) => {
    updateConfig((prev) => ({
      ...prev,
      widgets: prev.widgets.filter((w) => w.id !== widgetId),
    }));
    if (selectedWidgetId === widgetId) setSelectedWidgetId(null);
  };

  const handleUpdateWidget = (widgetId: string, patch: Partial<ReportWidget>) => {
    updateConfig((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) => (w.id === widgetId ? { ...w, ...patch } : w)),
    }));
  };

  const handleUpdateWidgetProps = (widgetId: string, propPatch: Partial<ReportWidget['properties']>) => {
    updateConfig((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) =>
        w.id === widgetId ? { ...w, properties: { ...w.properties, ...propPatch } } : w
      ),
    }));
  };

  const handleLayoutChange = (layout: readonly any[]) => {
    if (!currentReport) return;
    setCurrentReport((prev) => {
      if (!prev) return prev;
      let changed = false;
      const nextWidgets = prev.config.widgets.map((w) => {
        const item = layout.find((l) => l.i === w.id);
        if (!item) return w;
        if (w.x === item.x && w.y === item.y && w.w === item.w && w.h === item.h) return w;
        changed = true;
        return { ...w, x: item.x, y: item.y, w: item.w, h: item.h };
      });
      return changed ? { ...prev, config: { ...prev.config, widgets: nextWidgets } } : prev;
    });
  };

  // Calculated Fields (safe validation — zero new Function)
  const handleAddCalculatedField = () => {
    const cleanName = newCalcName.trim().replace(/\s+/g, '_');
    if (!cleanName) {
      setCalcFormulaError('Enter a field name.');
      return;
    }
    const validation = validateReportFormula(newCalcFormula);
    if (!validation.valid) {
      setCalcFormulaError(validation.error || 'Invalid formula syntax.');
      return;
    }
    setCalcFormulaError(null);
    const cf: CalculatedField = {
      id: `cf-${Date.now()}`,
      name: cleanName,
      formula: newCalcFormula.trim(),
    };
    updateConfig((prev) => ({
      ...prev,
      calculatedFields: [...(prev.calculatedFields || []), cf],
    }));
    setNewCalcName('');
    setNewCalcFormula('');
    toast.success(`Added calculated field "${cleanName}"`);
  };

  const selectedWidget = useMemo(
    () => currentReport?.config.widgets.find((w) => w.id === selectedWidgetId) || null,
    [currentReport?.config.widgets, selectedWidgetId]
  );

  // Filtered library list
  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter === 'PUBLISHED' && r.status !== 'Published') return false;
      if (statusFilter === 'DRAFTS' && r.status !== 'Draft') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          r.name.toLowerCase().includes(q) ||
          (r.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reports, statusFilter, searchQuery]);

  const requestExitBuilder = () => {
    if (isDirty) {
      setUnsavedModalOpen(true);
    } else {
      setCurrentReport(null);
      setViewMode('LIST');
    }
  };

  // ==========================================
  // LIBRARY VIEW
  // ==========================================
  if (viewMode === 'LIST' && !draftMode) {
    const libraryContent = (
      <div className="flex flex-col w-full min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 relative">
        <PageHeader
          title="Reports"
          description="Build, share, and embed live executive reports across your Modules, People & Organisations, Saved Queries, and Connectors."
          actions={
            <Button
              onClick={() => setNewReportModalOpen(true)}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2 rounded-lg shadow-xs transition-all cursor-pointer"
            >
              <Plus size={15} />
              <span>New Report</span>
            </Button>
          }
        />

        <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
          {/* Search & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reports..."
                className="h-8.5 w-full sm:w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
              {(['ALL', 'PUBLISHED', 'DRAFTS'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={cn(
                    'px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer',
                    statusFilter === tab
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  )}
                >
                  {tab === 'ALL' ? 'All Reports' : tab === 'PUBLISHED' ? 'Published' : 'Drafts'}
                </button>
              ))}
            </div>
          </div>

          {/* Error State */}
          {reportsError && (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle size={16} className="shrink-0" />
                <span>{reportsError}</span>
              </div>
              <Button variant="secondary" onClick={fetchReports}>
                <RefreshCw size={13} className="mr-1.5" />
                Retry
              </Button>
            </div>
          )}

          {/* Library Grid */}
          {loadingReports ? (
            <BuilderLibraryLoader icon={BarChart3} label="Loading reports..." />
          ) : filteredReports.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title={searchQuery ? 'No matching reports' : 'No reports yet'}
              description={
                searchQuery
                  ? `No reports matched "${searchQuery}". Try another search term.`
                  : 'Create your first report from a blank canvas, a template, or with Aurora AI.'
              }
              action={
                searchQuery
                  ? undefined
                  : { label: 'New Report', onClick: () => setNewReportModalOpen(true) }
              }
            />
          ) : (
            <BuilderLibraryGrid className="relative z-10">
              {filteredReports.map((report) => {
                const visualCount = report.config?.widgets?.length || 0;
                const dsType = report.config?.dataSource?.type;
                const subtitle =
                  dsType === 'saved_query'
                    ? 'Saved Query'
                    : dsType === 'external'
                      ? 'Connected App'
                      : (() => {
                          const tbl = report.config?.dataSource?.tables?.[0];
                          if (!tbl) return 'Aurora Data';
                          const plat = PLATFORM_DATA_SOURCES.find((p) => p.id === tbl);
                          if (plat) return plat.label;
                          const mod = customModules.find((m: any) => `module:${m.id}` === tbl);
                          return mod ? mod.name : 'Aurora Data';
                        })();

                return (
                  <BuilderLibraryCard
                    key={report.id}
                    title={report.name}
                    subtitle={subtitle}
                    description={report.description || 'Interactive workspace report'}
                    icon={<BarChart3 size={16} />}
                    footerLeft={
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={cn(
                            'w-1.5 h-1.5 rounded-full shrink-0',
                            report.status === 'Published' ? 'bg-emerald-500' : 'bg-zinc-400'
                          )}
                        />
                        <span>{report.status}</span>
                        <span>·</span>
                        <span>
                          {visualCount} {visualCount === 1 ? 'visual' : 'visuals'}
                        </span>
                      </span>
                    }
                    footerRight={
                      <span>Updated {new Date(report.updatedAt).toLocaleDateString()}</span>
                    }
                    onClick={() => openReportInBuilder(report)}
                    actions={
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateReport(report);
                          }}
                          title="Duplicate report"
                          className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEmbedModalReport(report);
                          }}
                          title="Embed in Workspace Page"
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                        >
                          <Layout size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRequestDelete(report);
                          }}
                          title="Delete report"
                          className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    }
                  />
                );
              })}
            </BuilderLibraryGrid>
          )}
        </div>

        {/* Modals */}
        <NewReportModal
          isOpen={newReportModalOpen}
          onClose={() => setNewReportModalOpen(false)}
          onSelectBlank={handleSelectBlank}
          onSelectTemplate={handleSelectTemplate}
          onGenerateAI={handleGenerateAI}
          templates={REPORT_TEMPLATES}
          generatingAI={generatingAI}
        />

        <EmbedReportInPageModal
          isOpen={Boolean(embedModalReport)}
          onClose={() => setEmbedModalReport(null)}
          report={embedModalReport}
          onReportUpdated={(updated) =>
            setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
          }
        />

        <DependencyDrawer
          isOpen={Boolean(dependencyDrawerReport)}
          onClose={() => setDependencyDrawerReport(null)}
          entityName={dependencyDrawerReport?.name || ''}
          entityType="Report"
          dependencies={dependencyItems}
        />

        <DeleteConfirmationModal
          isOpen={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
          isDeleting={deleting}
          itemName={deleteTarget?.name}
          title={`Delete "${deleteTarget?.name || 'Report'}"?`}
          description={
            deleteDependencies.length > 0
              ? `Warning: This report is currently embedded in ${deleteDependencies.length} workspace ${
                  deleteDependencies.length === 1 ? 'asset' : 'assets'
                } (${deleteDependencies.map((d) => d.name).join(', ')}). Deleting it will break those widgets.`
              : 'This report will be moved to the Recycling Bin and removed from your Reports library.'
          }
        />
      </div>
    );

    return embeddedInModal ? (
      libraryContent
    ) : (
      <StudioAccessGuard studioName="Report Studio">{libraryContent}</StudioAccessGuard>
    );
  }

  // ==========================================
  // BUILDER STUDIO VIEW (Module Studio Aligned)
  // ==========================================
  if (!currentReport) return null;

  const ds = currentReport.config.dataSource;

  const studioBody = (
    <div className="h-full w-full flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Unified Print Stylesheet */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #report-print-area, #report-print-area * { visibility: visible; }
          #report-print-area { position: absolute; inset: 0; padding: 16px; background: white; }
        }
      `}</style>

      {/* Gold-Standard Unified BuilderTopBar */}
      <BuilderTopBar
        compact={draftMode}
        builderName="Report Studio"
        builderIcon={BarChart3}
        title={currentReport.name}
        isDirty={isDirty}
        artifactDetails={{
          artifactType: 'Report',
          name: currentReport.name,
          description: currentReport.description,
          onUpdate: (vals: StudioArtifactDetailsValues) => {
            setCurrentReport((prev) =>
              prev ? { ...prev, name: vals.name, description: vals.description } : prev
            );
          },
        }}
        lifecycle={!draftMode && !String(currentReport.id).startsWith('draft_') ? lifecycle : undefined}
        onSave={() => saveReport(currentReport.status || 'Draft')}
        isSaving={saving}
        onClose={draftMode ? undefined : requestExitBuilder}
        right={
          <div className="flex items-center gap-1.5">
            {/* Undo / Redo */}
            <div className="hidden md:flex items-center border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-0.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyPast.length === 0}
                title="Undo"
                className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-35 cursor-pointer"
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyFuture.length === 0}
                title="Redo"
                className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-35 cursor-pointer"
              >
                <Redo2 size={14} />
              </button>
            </div>

            {/* Preview Toggle */}
            <button
              type="button"
              onClick={() => setPreviewMode((p) => !p)}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                previewMode
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/30'
                  : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
            >
              <Eye size={14} />
              <span className="hidden sm:inline">{previewMode ? 'Editing' : 'Preview'}</span>
            </button>

            {/* Unified AI Copilot Toggle */}
            <button
              type="button"
              onClick={() => setAiDrawerOpen((o) => !o)}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                aiDrawerOpen
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
            >
              <Sparkles size={14} />
              <span className="hidden sm:inline">AI</span>
            </button>

            {/* Overflow Menu (Embed, Share, Export, Where Used) */}
            {!draftMode && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOverflowMenuOpen((o) => !o)}
                  title="More actions"
                  className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <MoreHorizontal size={15} />
                </button>
                {overflowMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setOverflowMenuOpen(false)} />
                    <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl py-1.5 z-50 text-xs">
                      <button
                        type="button"
                        onClick={async () => {
                          setOverflowMenuOpen(false);
                          let target = currentReport;
                          if (String(target.id).startsWith('draft_')) {
                            const saved = await saveReport('Draft');
                            if (!saved) return;
                            target = saved;
                          }
                          setEmbedModalReport(target);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Layout size={14} className="text-indigo-500" />
                        <span>Embed in Workspace Page</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverflowMenuOpen(false);
                          setShareModalReport(currentReport);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Share2 size={14} className="text-zinc-500" />
                        <span>Share &amp; Developer API</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverflowMenuOpen(false);
                          handleOpenWhereUsed(currentReport);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Link2 size={14} className="text-zinc-500" />
                        <span>Where Used</span>
                      </button>
                      <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                      <button
                        type="button"
                        onClick={() => {
                          setOverflowMenuOpen(false);
                          handleExportReport('csv');
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Download size={14} className="text-zinc-500" />
                        <span>Export CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverflowMenuOpen(false);
                          handleExportReport('json');
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Download size={14} className="text-zinc-500" />
                        <span>Export JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverflowMenuOpen(false);
                          window.print();
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Printer size={14} className="text-zinc-500" />
                        <span>Print / Save PDF</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        }
      />

      {/* 3-Pane Workspace + Docked Unified AI Copilot */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* LEFT PANEL: Data / Visuals / Filters */}
        <AnimatePresence initial={false}>
          {!previewMode && leftOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 320, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="shrink-0 bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 flex flex-col h-full overflow-hidden"
            >
              {/* Uniform h-11 Sub-Header */}
              <div className="h-11 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-950 p-0.5 rounded-lg flex-1">
                  {[
                    { id: 'data', label: 'Data', icon: Database },
                    { id: 'visuals', label: 'Visuals', icon: BarChart3 },
                    { id: 'filters', label: 'Filters', icon: Filter },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLeftTab(tab.id as any)}
                      className={cn(
                        'flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-md transition-all cursor-pointer',
                        leftTab === tab.id
                          ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                          : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                      )}
                    >
                      <tab.icon size={12} />
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setLeftOpen(false)}
                  title="Collapse panel"
                  className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <PanelLeftClose size={14} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
                {leftTab === 'data' && (
                  <>
                    {/* Data Source Type */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Data Source
                      </label>
                      <select
                        value={ds.type}
                        onChange={(e) => {
                          const nextType = e.target.value as 'local' | 'saved_query' | 'external';
                          updateConfig((prev) => ({
                            ...prev,
                            dataSource: {
                              ...prev.dataSource,
                              type: nextType,
                              tables: nextType === 'local' ? prev.dataSource.tables.length ? prev.dataSource.tables : ['records'] : [],
                            },
                          }));
                        }}
                        className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500"
                      >
                        <option value="local">Aurora Data (Modules &amp; Platform)</option>
                        <option value="saved_query">Saved Query</option>
                        <option value="external">Connected App (Connector)</option>
                      </select>
                    </div>

                    {/* Local Aurora Data Picker */}
                    {ds.type === 'local' && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Primary Data Source
                        </label>
                        <select
                          value={ds.tables[0] || 'records'}
                          onChange={(e) => {
                            const nextTable = e.target.value;
                            updateConfig((prev) => ({
                              ...prev,
                              dataSource: { ...prev.dataSource, tables: [nextTable] },
                            }));
                          }}
                          className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500"
                        >
                          <optgroup label="Platform Data">
                            {PLATFORM_DATA_SOURCES.map((src) => (
                              <option key={src.id} value={src.id}>
                                {src.label}
                              </option>
                            ))}
                          </optgroup>
                          {customModules.length > 0 && (
                            <optgroup label="Modules">
                              {customModules.map((mod: any) => (
                                <option key={mod.id} value={`module:${mod.id}`}>
                                  {mod.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>

                        {/* Related Data (Plain-English Joins) */}
                        <div className="pt-3 mt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              Related Data ({(ds.relationships || []).length})
                            </span>
                            <button
                              type="button"
                              onClick={() => setAddingJoin((v) => !v)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              <Plus size={12} />
                              <span>{addingJoin ? 'Cancel' : 'Link Data Source'}</span>
                            </button>
                          </div>

                          {addingJoin && (
                            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                                  Related Data Source
                                </label>
                                <select
                                  value={newJoinTable}
                                  onChange={(e) => setNewJoinTable(e.target.value)}
                                  className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                                >
                                  <optgroup label="Platform Data">
                                    {PLATFORM_DATA_SOURCES.map((src) => (
                                      <option key={src.id} value={src.id}>
                                        {src.label}
                                      </option>
                                    ))}
                                  </optgroup>
                                  {customModules.length > 0 && (
                                    <optgroup label="Modules">
                                      {customModules.map((mod: any) => (
                                        <option key={mod.id} value={`module:${mod.id}`}>
                                          {mod.name}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                </select>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                                    Match Field (Primary)
                                  </label>
                                  <select
                                    value={newJoinPrimaryKey}
                                    onChange={(e) => setNewJoinPrimaryKey(e.target.value)}
                                    className="w-full h-8 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                                  >
                                    {availableFields.map((f) => (
                                      <option key={f.name} value={f.name}>
                                        {f.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="space-y-1">
                                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                                    Related Field
                                  </label>
                                  <input
                                    type="text"
                                    value={newJoinForeignKey}
                                    onChange={(e) => setNewJoinForeignKey(e.target.value)}
                                    placeholder="id"
                                    className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                                  />
                                </div>
                              </div>

                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                                  Matching Behaviour
                                </label>
                                <select
                                  value={newJoinType}
                                  onChange={(e) => setNewJoinType(e.target.value as 'left' | 'inner')}
                                  className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                                >
                                  <option value="left">Include all primary rows</option>
                                  <option value="inner">Only matching rows</option>
                                </select>
                              </div>

                              <Button
                                variant="secondary"
                                className="w-full"
                                onClick={() => {
                                  if (!newJoinTable || !newJoinPrimaryKey || !newJoinForeignKey.trim()) return;
                                  const nextRel: TableRelationship = {
                                    id: `rel-${Date.now()}`,
                                    joinTable: newJoinTable,
                                    primaryKey: newJoinPrimaryKey,
                                    foreignKey: newJoinForeignKey.trim(),
                                    type: newJoinType,
                                  };
                                  updateConfig((prev) => ({
                                    ...prev,
                                    dataSource: {
                                      ...prev.dataSource,
                                      relationships: [...(prev.dataSource.relationships || []), nextRel],
                                    },
                                  }));
                                  setAddingJoin(false);
                                  toast.success('Linked related data source');
                                }}
                              >
                                Save Link
                              </Button>
                            </div>
                          )}

                          {(ds.relationships || []).length > 0 && (
                            <div className="space-y-1.5">
                              {(ds.relationships || []).map((rel) => {
                                const friendlyTarget =
                                  PLATFORM_DATA_SOURCES.find((p) => p.id === rel.joinTable)?.label ||
                                  customModules.find((m: any) => `module:${m.id}` === rel.joinTable)?.name ||
                                  rel.joinTable;
                                return (
                                  <div
                                    key={rel.id}
                                    className="px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                        {friendlyTarget}
                                      </div>
                                      <div className="text-[10px] text-zinc-500 truncate">
                                        {humanizeFieldName(rel.primaryKey)} → {humanizeFieldName(rel.foreignKey)} (
                                        {rel.type === 'inner' ? 'Matching only' : 'All primary'})
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateConfig((prev) => ({
                                          ...prev,
                                          dataSource: {
                                            ...prev.dataSource,
                                            relationships: (prev.dataSource.relationships || []).filter(
                                              (r) => r.id !== rel.id
                                            ),
                                          },
                                        }))
                                      }
                                      title="Remove link"
                                      className="text-zinc-400 hover:text-rose-500 cursor-pointer shrink-0"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Real Saved Query Picker */}
                    {ds.type === 'saved_query' && (
                      <div className="space-y-2">
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Saved Query
                        </label>
                        {savedQueries.length === 0 ? (
                          <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                            No saved queries found. Create one in Query Explorer first.
                          </div>
                        ) : (
                          <select
                            value={ds.queryId || ''}
                            onChange={(e) => {
                              const q = savedQueries.find((item) => item.id === e.target.value);
                              updateConfig((prev) => ({
                                ...prev,
                                dataSource: {
                                  ...prev.dataSource,
                                  queryId: e.target.value,
                                  querySql: q?.sql,
                                },
                              }));
                            }}
                            className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500"
                          >
                            <option value="">Choose a saved query...</option>
                            {savedQueries.map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    {/* Real Active Connector Picker (Zero Mocks!) */}
                    {ds.type === 'external' && (
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Active Connector
                          </label>
                          {connectors.length === 0 ? (
                            <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-500 space-y-2">
                              <p>No active Connectors configured yet.</p>
                              <button
                                type="button"
                                onClick={() => navigate('/workspace/settings/connectors')}
                                className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
                              >
                                Open Connector Studio →
                              </button>
                            </div>
                          ) : (
                            <select
                              value={ds.connectorId || ''}
                              onChange={(e) =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  dataSource: { ...prev.dataSource, connectorId: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500"
                            >
                              <option value="">Select a connector...</option>
                              {connectors.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        {connectors.length > 0 && (
                          <div className="space-y-1.5">
                            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                              Endpoint Path
                            </label>
                            <input
                              type="text"
                              value={ds.connectorEndpoint || ''}
                              onChange={(e) =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  dataSource: { ...prev.dataSource, connectorEndpoint: e.target.value },
                                }))
                              }
                              placeholder="/v1/items"
                              className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Available Fields Summary */}
                    <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Available Fields ({availableFields.length})
                        </span>
                        <button
                          type="button"
                          onClick={executeCurrentReport}
                          title="Refresh data"
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 cursor-pointer"
                        >
                          <RefreshCw size={12} className={executing ? 'animate-spin' : ''} />
                        </button>
                      </div>
                      <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                        {availableFields.map((f) => (
                          <div
                            key={f.name}
                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/60 dark:border-zinc-800/80"
                          >
                            <span className="text-zinc-800 dark:text-zinc-200 font-medium truncate">
                              {f.label}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 capitalize shrink-0">
                              {f.type}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {leftTab === 'visuals' && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Click any visual below to add it to your report canvas.
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {VISUAL_TYPES.map((vt) => (
                        <button
                          key={vt.type}
                          type="button"
                          onClick={() => handleAddWidget(vt.type)}
                          className="w-full p-3 rounded-xl bg-zinc-50/80 dark:bg-zinc-950 hover:bg-indigo-50/60 dark:hover:bg-indigo-500/10 border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 flex items-center gap-3 text-left transition-all cursor-pointer group"
                        >
                          <div className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                            <vt.icon size={16} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                              {vt.label}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {vt.description}
                            </div>
                          </div>
                          <Plus size={14} className="ml-auto text-zinc-400 group-hover:text-indigo-600" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {leftTab === 'filters' && (
                  <div className="space-y-5">
                    {/* Default Date Range */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <Calendar size={12} />
                        <span>Default Date Range</span>
                      </div>
                      <select
                        value={currentReport.config.dateRange?.preset || 'all'}
                        onChange={(e) => {
                          const preset = e.target.value as ReportDateRangePreset;
                          const nextDr: ReportDateRangeConfig = {
                            field: currentReport.config.dateRange?.field || 'created_at',
                            preset,
                          };
                          updateConfig((prev) => ({ ...prev, dateRange: nextDr }));
                          setActiveDateRange(nextDr);
                        }}
                        className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                      >
                        {DATE_RANGE_PRESETS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Interactive Slicers */}
                    <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Report Filter Controls
                      </label>
                      <select
                        value=""
                        onChange={(e) => {
                          const field = e.target.value;
                          if (!field) return;
                          updateConfig((prev) => ({
                            ...prev,
                            slicers: prev.slicers?.includes(field)
                              ? prev.slicers
                              : [...(prev.slicers || []), field],
                          }));
                        }}
                        className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                      >
                        <option value="">+ Add filter field...</option>
                        {availableFields.map((f) => (
                          <option key={f.name} value={f.name}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(currentReport.config.slicers || []).map((sf) => (
                          <span
                            key={sf}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[11px] font-medium"
                          >
                            {humanizeFieldName(sf)}
                            <button
                              type="button"
                              onClick={() =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  slicers: (prev.slicers || []).filter((s) => s !== sf),
                                }))
                              }
                              className="hover:text-rose-500 cursor-pointer"
                            >
                              <X size={11} />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Safe Calculated Fields */}
                    <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <Calculator size={12} />
                        <span>Calculated Fields</span>
                      </div>
                      <input
                        type="text"
                        value={newCalcName}
                        onChange={(e) => setNewCalcName(e.target.value)}
                        placeholder="Field name (e.g. age_days)"
                        className="w-full h-8 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                      />
                      <textarea
                        rows={2}
                        value={newCalcFormula}
                        onChange={(e) => setNewCalcFormula(e.target.value)}
                        placeholder='e.g. TIMESPAN("days", {created_at}, TODAY())'
                        className="w-full p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono outline-none focus:border-indigo-500 resize-none"
                      />
                      {calcFormulaError && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400">{calcFormulaError}</p>
                      )}
                      <Button variant="secondary" className="w-full" onClick={handleAddCalculatedField}>
                        <Plus size={13} className="mr-1" />
                        Add Calculated Field
                      </Button>

                      {(currentReport.config.calculatedFields || []).length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {(currentReport.config.calculatedFields || []).map((cf) => (
                            <div
                              key={cf.id}
                              className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                  {humanizeFieldName(cf.name)}
                                </div>
                                <div className="font-mono text-[10px] text-zinc-500 truncate">
                                  {cf.formula}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateConfig((prev) => ({
                                    ...prev,
                                    calculatedFields: (prev.calculatedFields || []).filter((x) => x.id !== cf.id),
                                  }))
                                }
                                className="text-zinc-400 hover:text-rose-500 cursor-pointer shrink-0"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* CENTER CANVAS */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Subtle Canvas Sub-Bar */}
          <div className="h-11 px-4 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/70 dark:bg-zinc-900/50 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              {!previewMode && !leftOpen && (
                <button
                  type="button"
                  onClick={() => setLeftOpen(true)}
                  title="Show Data & Visuals panel"
                  className="p-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  <PanelLeftOpen size={15} />
                </button>
              )}
              <span className="font-medium text-zinc-700 dark:text-zinc-200">
                {executionResult
                  ? `${executionResult.filteredRows.toLocaleString()} records`
                  : executing
                    ? 'Loading data...'
                    : 'Ready'}
              </span>
              {executionResult && (
                <span className="text-[11px] text-zinc-400">· {executionResult.durationMs}ms</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!previewMode && !rightOpen && (
                <button
                  type="button"
                  onClick={() => setRightOpen(true)}
                  title="Show Visual Inspector"
                  className="p-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  <PanelRightOpen size={15} />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Print/Canvas Area */}
          <div id="report-print-area" className="flex-1 overflow-y-auto p-5 sm:p-6">
            {executeError && (
              <div className="mb-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{executeError}</span>
                </div>
                <button
                  type="button"
                  onClick={executeCurrentReport}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/30 font-medium cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            <ReportRenderer
              config={currentReport.config}
              executionResult={executionResult}
              loading={executing}
              editable={!previewMode}
              selectedWidgetId={selectedWidgetId}
              onSelectWidget={(id) => {
                setSelectedWidgetId(id);
                setRightOpen(true);
              }}
              onDuplicateWidget={handleDuplicateWidget}
              onDeleteWidget={handleDeleteWidget}
              onLayoutChange={handleLayoutChange}
              activeFilters={activeFilters}
              onFilterChange={(field, value) =>
                setActiveFilters((prev) => ({ ...prev, [field]: value }))
              }
              onClearFilters={() => setActiveFilters({})}
              activeDateRange={activeDateRange || currentReport.config.dateRange}
              onDateRangeChange={(next) => setActiveDateRange(next)}
              chartPalette={brandChartColors}
              onOpenRecord={(recordId, moduleId) => {
                if (moduleId) {
                  navigate(`/workspace/module/${moduleId}/record/${recordId}`);
                }
              }}
            />
          </div>
        </main>

        {/* RIGHT PANEL: Visual Inspector */}
        <AnimatePresence initial={false}>
          {!previewMode && rightOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 320, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="shrink-0 bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col h-full overflow-hidden"
            >
              <div className="h-11 px-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                  <SlidersHorizontal size={13} className="text-indigo-500" />
                  <span>Visual Settings</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRightOpen(false)}
                  title="Collapse inspector"
                  className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <PanelRightClose size={14} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                {!selectedWidget ? (
                  <div className="py-16 text-center text-zinc-400 dark:text-zinc-500 space-y-1.5">
                    <SlidersHorizontal size={20} className="mx-auto opacity-50" />
                    <p className="font-medium text-zinc-600 dark:text-zinc-300">No visual selected</p>
                    <p className="text-[11px]">Click any card on the canvas to configure its fields, formatting, and style.</p>
                  </div>
                ) : selectedWidget.type === 'global_metric' ? (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Title</label>
                      <input
                        type="text"
                        value={selectedWidget.title}
                        onChange={(e) => handleUpdateWidget(selectedWidget.id, { title: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                    <GlobalMetricConfigPanel
                      config={selectedWidget.properties.metricConfig || { kpiId: '', variant: 'standard' }}
                      onChange={(mc) => handleUpdateWidgetProps(selectedWidget.id, { metricConfig: mc })}
                    />
                  </div>
                ) : (
                  <>
                    {/* Title */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                        Visual Title
                      </label>
                      <input
                        type="text"
                        value={selectedWidget.title}
                        onChange={(e) => handleUpdateWidget(selectedWidget.id, { title: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>

                    {/* Visual Type */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                        Chart Type
                      </label>
                      <select
                        value={selectedWidget.type}
                        onChange={(e) =>
                          handleUpdateWidget(selectedWidget.id, {
                            type: e.target.value as ReportWidgetType,
                          })
                        }
                        className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                      >
                        {VISUAL_TYPES.filter((v) => v.type !== 'global_metric').map((vt) => (
                          <option key={vt.type} value={vt.type}>
                            {vt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Group By (X-Axis) */}
                    {selectedWidget.type !== 'kpi' && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                          Group By
                        </label>
                        <select
                          value={selectedWidget.properties.xAxisKey}
                          onChange={(e) =>
                            handleUpdateWidgetProps(selectedWidget.id, { xAxisKey: e.target.value })
                          }
                          className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                        >
                          {availableFields.map((f) => (
                            <option key={f.name} value={f.name}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Calculation & Value Field */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                          Calculation
                        </label>
                        <select
                          value={selectedWidget.properties.aggregate}
                          onChange={(e) =>
                            handleUpdateWidgetProps(selectedWidget.id, {
                              aggregate: e.target.value as ReportAggregateType,
                            })
                          }
                          className="w-full h-9 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                        >
                          <option value="count">Count</option>
                          <option value="sum">Sum</option>
                          <option value="avg">Average</option>
                          <option value="min">Minimum</option>
                          <option value="max">Maximum</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                          Value Field
                        </label>
                        <select
                          value={selectedWidget.properties.yAxisKey}
                          onChange={(e) =>
                            handleUpdateWidgetProps(selectedWidget.id, { yAxisKey: e.target.value })
                          }
                          className="w-full h-9 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                        >
                          {availableFields.map((f) => (
                            <option key={f.name} value={f.name}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Number Formatting & Sort Order */}
                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                          Number Format
                        </label>
                        <select
                          value={selectedWidget.properties.numberFormat || 'number'}
                          onChange={(e) =>
                            handleUpdateWidgetProps(selectedWidget.id, {
                              numberFormat: e.target.value as ReportNumberFormat,
                            })
                          }
                          className="w-full h-9 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                        >
                          <option value="number">Number (1,234)</option>
                          <option value="compact">Compact (1.2K)</option>
                          <option value="currency">Currency ($1,234)</option>
                          <option value="percent">Percent (42.5%)</option>
                        </select>
                      </div>

                      {selectedWidget.type !== 'kpi' && (
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                            Sort Order
                          </label>
                          <select
                            value={selectedWidget.properties.sortOrder || 'none'}
                            onChange={(e) =>
                              handleUpdateWidgetProps(selectedWidget.id, {
                                sortOrder: e.target.value as ReportSortOrder,
                              })
                            }
                            className="w-full h-9 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                          >
                            <option value="none">Default</option>
                            <option value="value_desc">Highest first</option>
                            <option value="value_asc">Lowest first</option>
                            <option value="label_asc">A → Z</option>
                            <option value="label_desc">Z → A</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Top-N Limit */}
                    {selectedWidget.type !== 'kpi' && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                          Limit Results (Top N)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={selectedWidget.properties.topN || ''}
                          onChange={(e) =>
                            handleUpdateWidgetProps(selectedWidget.id, {
                              topN: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                          placeholder="Show all"
                          className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                    )}

                    {/* Brand Kit Color Swatches */}
                    <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                        Accent Color (Brand Kit)
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {brandChartColors.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => handleUpdateWidgetProps(selectedWidget.id, { color: hex })}
                            className={cn(
                              'w-6 h-6 rounded-full transition-transform cursor-pointer',
                              selectedWidget.properties.color === hex
                                ? 'ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-zinc-900 scale-110'
                                : 'hover:scale-105'
                            )}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Display Toggles */}
                    {selectedWidget.type !== 'kpi' && selectedWidget.type !== 'table' && (
                      <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                          Display Options
                        </label>
                        {[
                          { key: 'showGridlines', label: 'Show gridlines', def: true },
                          { key: 'showLegend', label: 'Show legend', def: true },
                          { key: 'showTooltip', label: 'Show hover tooltips', def: true },
                          { key: 'showDataLabels', label: 'Show value labels', def: false },
                        ].map((opt) => (
                          <label
                            key={opt.key}
                            className="flex items-center justify-between py-1 cursor-pointer"
                          >
                            <span className="text-zinc-700 dark:text-zinc-300">{opt.label}</span>
                            <input
                              type="checkbox"
                              checked={
                                (selectedWidget.properties as any)[opt.key] !== undefined
                                  ? Boolean((selectedWidget.properties as any)[opt.key])
                                  : opt.def
                              }
                              onChange={(e) =>
                                handleUpdateWidgetProps(selectedWidget.id, {
                                  [opt.key]: e.target.checked,
                                })
                              }
                              className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* UNIFIED AURORA AI COPILOT DRAWER */}
        <StudioAICopilotDrawer
          isOpen={aiDrawerOpen}
          onClose={() => setAiDrawerOpen(false)}
          entityContext={{
            domain: 'report_studio',
            id: currentReport.id,
            title: currentReport.name,
            status: currentReport.status,
            keyAttributes: {
              dataSource: currentReport.config.dataSource,
              widgetCount: currentReport.config.widgets.length,
              widgets: currentReport.config.widgets.map((w) => ({
                id: w.id,
                type: w.type,
                title: w.title,
                properties: w.properties,
              })),
              slicers: currentReport.config.slicers || [],
              availableFields: availableFields.map((f) => f.name),
            },
          }}
        />
      </div>

      {/* Studio Modals */}
      <StudioArtifactDetailsModal
        isOpen={detailsModalOpen}
        mode="edit"
        artifactType="Report"
        name={currentReport.name}
        description={currentReport.description}
        onCancel={() => setDetailsModalOpen(false)}
        onConfirm={async (vals: StudioArtifactDetailsValues) => {
          setDetailsModalOpen(false);
          await saveReport(currentReport.status || 'Draft', vals);
        }}
      />

      <UnsavedChangesModal
        isOpen={unsavedModalOpen}
        entityName="Report Studio"
        isSaving={saving}
        onCancel={() => setUnsavedModalOpen(false)}
        onDiscardAndExit={() => {
          setUnsavedModalOpen(false);
          setCurrentReport(null);
          setViewMode('LIST');
        }}
        onSaveAndExit={async () => {
          const saved = await saveReport(currentReport.status || 'Draft');
          if (saved) {
            setUnsavedModalOpen(false);
            setCurrentReport(null);
            setViewMode('LIST');
          }
        }}
      />

      <EmbedReportInPageModal
        isOpen={Boolean(embedModalReport)}
        onClose={() => setEmbedModalReport(null)}
        report={embedModalReport}
        onReportUpdated={(updated) => {
          setCurrentReport(updated);
          setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        }}
      />

      <ShareEmbedModal
        isOpen={Boolean(shareModalReport)}
        onClose={() => setShareModalReport(null)}
        entityName={shareModalReport?.name || ''}
        entityId={shareModalReport?.id || ''}
        entityType="Report"
        tenantId={tenant?.id}
      />

      <DependencyDrawer
        isOpen={Boolean(dependencyDrawerReport)}
        onClose={() => setDependencyDrawerReport(null)}
        entityName={dependencyDrawerReport?.name || ''}
        entityType="Report"
        dependencies={dependencyItems}
      />
    </div>
  );

  // In draftMode or embeddedInModal, render directly without nested BuilderOverlayShell
  if (draftMode || embeddedInModal) {
    return studioBody;
  }

  return (
    <StudioAccessGuard studioName="Report Studio">
      <BuilderOverlayShell isOpen onBackdropClick={requestExitBuilder} onEscape={requestExitBuilder}>
        {studioBody}
      </BuilderOverlayShell>
    </StudioAccessGuard>
  );
};
