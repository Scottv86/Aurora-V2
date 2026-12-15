import React, { useState, useEffect, useMemo } from 'react';
import { 
  BarChart2, Plus, Trash2, Edit2, Eye, 
  Save, Check, BarChart, LineChart, 
  PieChart, Layers, Table, Activity, TrendingUp, Info, Printer,
  GripVertical, Search, Layout, X
} from 'lucide-react';




import { 
  ResponsiveContainer, BarChart as ReBarChart, Bar, 
  LineChart as ReLineChart, Line, AreaChart as ReAreaChart, Area,
  PieChart as RePieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend 
} from 'recharts';
import ReactGridLayout, { useContainerWidth } from 'react-grid-layout';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { useBrandKits } from '../../../hooks/useBrandKits';
import { Button } from '../../../components/UI/Primitives';
import { PageHeader } from '../../../components/UI/PageHeader';
import { EmptyState } from '../../../components/UI/EmptyState';
import { TrashService } from '../../../services/trashService';
import { DeleteConfirmationModal } from '../../../components/Common/DeleteConfirmationModal';
import { UnsavedChangesModal } from '../../../components/Common/UnsavedChangesModal';
import { BuilderSaveButton } from '../../../components/Builders/Common/BuilderSaveButton';
import {
  StudioVersionBadge,
  StudioLifecycleToolbar,
} from '../../../components/Builders/Common/StudioLifecycleControls';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import {
  StudioArtifactDetailsModal,
  StudioArtifactDetailsValues,
  useArtifactDetailsGuard,
} from '../../../components/Builders/Common/StudioArtifactDetailsModal';
import { API_BASE_URL } from '../../../config';
import { builderCache } from '../../../utils/builderCache';
import { queryTemplateCatalog, getTemplateById, getCachedTemplateCatalog } from '../../../services/templateService';




import { toast } from 'sonner';
import { cn, flattenFields } from '../../../lib/utils';
import { useNavigate, useLocation } from 'react-router-dom';
import { createFormulaContext } from '../../../lib/formulaEngine';
import { VisualSkeleton } from '../../WorkspacePage/WorkspacePageView';
import { NewReportModal } from '../../../components/Modals/NewReportModal';
import { EmbedReportInPageModal } from '../../../components/Modals/EmbedReportInPageModal';
import { BuilderOverlayShell } from '../../../components/Builders/Common/BuilderOverlayShell';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../../components/Builders/Common/BuilderLibraryCard';
import { GlobalMetricEmbed } from '../../../components/UI/GlobalMetricEmbed';
import { GlobalMetricConfigPanel } from '../../../components/UI/GlobalMetricConfigPanel';
import { GlobalMetricEmbedConfig } from '../../../types/kpi';

// Types
export interface ReportWidget {
  id: string;
  type: 'bar' | 'line' | 'area' | 'pie' | 'kpi' | 'table' | 'global_metric';
  title: string;
  w: number; // 4 (1/3), 6 (1/2), 8 (2/3), 12 (full)
  h?: number;
  x?: number;
  y?: number;
  properties: {
    xAxisKey: string;
    yAxisKey: string;
    aggregate: 'count' | 'sum' | 'avg' | 'min' | 'max';
    color?: string;
    showGridlines?: boolean;
    showLegend?: boolean;
    showTooltip?: boolean;
    metricConfig?: GlobalMetricEmbedConfig;
  };
}

export interface TableRelationship {
  id: string;
  joinTable: string; // e.g. "tenant_members"
  primaryKey: string; // e.g. "member_id" or "id"
  foreignKey: string; // e.g. "id" or "role_id"
  type: 'left' | 'inner';
}

export interface CalculatedField {
  id: string;
  name: string; // e.g. "age_days"
  formula: string; // e.g. "TIMESPAN(\"days\", {created_at}, TODAY())"
}

export interface ReportConfig {
  dataSource: {
    type: 'local' | 'external' | 'saved_query';
    connectorId?: string;
    queryId?: string;
    querySql?: string;
    tables: string[];
    relationships?: TableRelationship[];
  };
  widgets: ReportWidget[];
  slicers?: string[];
  calculatedFields?: CalculatedField[];
}

export interface Report {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  config: ReportConfig;
  status: 'Draft' | 'Published';
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

// Templates Definitions
export const REPORT_TEMPLATES = [
  {
    id: 'case_backlog',
    name: 'Case Backlog & SLA Performance',
    description: 'Visualise active case distributions, resolution times, and current backlog status.',
    config: {
      dataSource: { type: 'local', tables: ['records'] },
      widgets: [
        {
          id: 'widget-1',
          type: 'kpi',
          title: 'Total Active Cases',
          w: 4,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#6366f1' }
        },
        {
          id: 'widget-2',
          type: 'bar',
          title: 'Cases by Status',
          w: 8,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#6366f1' }
        },
        {
          id: 'widget-3',
          type: 'table',
          title: 'Recent Cases Log',
          w: 12,
          properties: { xAxisKey: 'module_id', yAxisKey: 'status', aggregate: 'count', color: '#8b5cf6' }
        }
      ]
    }
  },
  {
    id: 'workforce_allocation',
    name: 'Workforce Allocation & Teams',
    description: 'Overview of team sizes, role distributions, and staff license status.',
    config: {
      dataSource: { type: 'local', tables: ['tenant_members'] },
      widgets: [
        {
          id: 'widget-wf-1',
          type: 'kpi',
          title: 'Total Active Staff',
          w: 4,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#10b981' }
        },
        {
          id: 'widget-wf-2',
          type: 'pie',
          title: 'Staff by Role ID',
          w: 8,
          properties: { xAxisKey: 'role_id', yAxisKey: 'id', aggregate: 'count', color: '#3b82f6' }
        }
      ]
    }
  },
  {
    id: 'automation_success',
    name: 'Workflow Automation Audit',
    description: 'Audit log summary of automated rules, triggers, and runs performance.',
    config: {
      dataSource: { type: 'local', tables: ['automations', 'automation_runs'] },
      widgets: [
        {
          id: 'widget-auto-1',
          type: 'kpi',
          title: 'Configured Automations',
          w: 4,
          properties: { xAxisKey: 'enabled', yAxisKey: 'id', aggregate: 'count', color: '#f59e0b' }
        },
        {
          id: 'widget-auto-2',
          type: 'area',
          title: 'Automation Success Rate',
          w: 8,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#8b5cf6' }
        }
      ]
    }
  },
  {
    id: 'service_desk_outcomes',
    name: 'Service Desk Outcomes & Contact Drivers',
    description: 'Wrap-up disposition codes, primary customer interaction topics, FCR rate, and handle times.',
    config: {
      dataSource: { type: 'local', tables: ['service_desk_sessions'] },
      slicers: ['channel_type', 'wrap_up_outcome', 'wrap_up_topic'],
      widgets: [
        {
          id: 'widget-sd-1',
          type: 'kpi',
          title: 'Total Interactions',
          w: 4,
          properties: { xAxisKey: 'status', yAxisKey: 'id', aggregate: 'count', color: '#6366f1' }
        },
        {
          id: 'widget-sd-2',
          type: 'bar',
          title: 'Interactions by Wrap-Up Outcome',
          w: 8,
          properties: { xAxisKey: 'wrap_up_outcome', yAxisKey: 'id', aggregate: 'count', color: '#6366f1' }
        },
        {
          id: 'widget-sd-3',
          type: 'pie',
          title: 'Primary Contact Topics',
          w: 6,
          properties: { xAxisKey: 'wrap_up_topic', yAxisKey: 'id', aggregate: 'count', color: '#10b981' }
        },
        {
          id: 'widget-sd-4',
          type: 'bar',
          title: 'Avg Handle Time (s) by Topic',
          w: 6,
          properties: { xAxisKey: 'wrap_up_topic', yAxisKey: 'handle_duration_seconds', aggregate: 'avg', color: '#3b82f6' }
        }
      ]
    }
  },
  {
    id: 'external_pipeline',
    name: 'Salesforce Connector pipeline',
    description: 'Simulated dashboard connected to Salesforce external records leads pipeline.',
    config: {
      dataSource: { type: 'external', connectorId: 'salesforce', tables: ['leads'] },
      widgets: [
        {
          id: 'widget-ext-1',
          type: 'kpi',
          title: 'Total Pipelines Deal Size',
          w: 4,
          properties: { xAxisKey: 'status', yAxisKey: 'value', aggregate: 'sum', color: '#10b981' }
        },
        {
          id: 'widget-ext-2',
          type: 'bar',
          title: 'Deals by Lead Source',
          w: 8,
          properties: { xAxisKey: 'source', yAxisKey: 'value', aggregate: 'sum', color: '#3b82f6' }
        }
      ]
    }
  }
];

const COLORS = ['#6366f1', '#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6'];

interface ReportBuilderCanvasProps {
  currentReport: any;
  isPreview: boolean;
  selectedWidgetId: string | null;
  setSelectedWidgetId: (id: string | null) => void;
  layout: any[];
  handleLayoutChange: (newLayout: any[]) => void;
  getAggregatedData: (widget: any) => any[];
  handleDeleteWidget: (widgetId: string) => void;
  COLORS: string[];
  handleChartElementClick: (field: string, value: any) => void;
  activeFilters: Record<string, any>;
  handleSlicerChange: (field: string, value: any) => void;
  getUniqueValuesForField: (field: string) => any[];
  handleClearFilters: () => void;
  sourcesLoading: boolean;
}

const ReportBuilderCanvas = ({
  currentReport,
  isPreview,
  selectedWidgetId,
  setSelectedWidgetId,
  layout,
  handleLayoutChange,
  getAggregatedData,
  handleDeleteWidget,
  COLORS,
  handleChartElementClick,
  activeFilters,
  handleSlicerChange,
  getUniqueValuesForField,
  handleClearFilters,
  sourcesLoading
}: ReportBuilderCanvasProps) => {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const activeSlicers = currentReport.config.slicers || [];

  return (
    <div ref={containerRef} className="w-full space-y-6">
      {/* Global Slicers Filter Bar */}
      {activeSlicers.length > 0 && (
        <div className="p-4 bg-white/50 dark:bg-zinc-950/20 border border-zinc-200/30 dark:border-white/5 rounded-3xl flex flex-wrap gap-4 items-center justify-between shadow-sm">
          <div className="flex flex-wrap gap-4 items-center">
            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Filters:</span>
            {activeSlicers.map((field: string) => {
              const uniqueValues = getUniqueValuesForField(field);
              const activeVal = activeFilters[field];

              return (
                <div key={field} className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-zinc-550 dark:text-zinc-450 capitalize">
                    {field.split('.').pop()?.replace('_', ' ')}:
                  </span>
                  <select
                    value={activeVal || ''}
                    onChange={(e) => handleSlicerChange(field, e.target.value)}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-1 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:ring-1 focus:ring-indigo-500/30"
                  >
                    <option value="">All</option>
                    {uniqueValues.map(val => (
                      <option key={val} value={val}>{String(val)}</option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
          {Object.keys(activeFilters).length > 0 && (
            <button
              onClick={() => handleClearFilters()}
              className="text-[10px] text-red-550 hover:text-red-450 dark:text-red-400 dark:hover:text-red-300 font-bold px-3 py-1 bg-red-500/5 hover:bg-red-500/10 border border-red-500/10 rounded-xl cursor-pointer transition-colors"
            >
              Clear Filters
            </button>
          )}
        </div>
      )}

      {mounted && (
        <ReactGridLayout
          className="layout"
          layout={layout}
          width={width}
          onLayoutChange={handleLayoutChange}
          gridConfig={{
            cols: 12,
            rowHeight: 50,
            margin: [24, 24]
          }}
          dragConfig={{
            enabled: !isPreview,
            handle: ".drag-handle"
          }}
          resizeConfig={{
            enabled: !isPreview
          }}
        >
          {currentReport.config.widgets.map((widget: any) => {
            const isSelected = selectedWidgetId === widget.id;
            const aggData = getAggregatedData(widget);

            return (
              <div
                key={widget.id}
                onClick={() => {
                  if (!isPreview) setSelectedWidgetId(widget.id);
                }}
                className={cn(
                  "p-5 rounded-3xl border flex flex-col justify-between relative group shadow-sm bg-white/40 dark:bg-white/[0.02] overflow-hidden select-none",
                  !isPreview && isSelected ? "border-indigo-500 ring-2 ring-indigo-500/10" : "border-zinc-200/50 dark:border-white/5",
                  !isPreview && "cursor-pointer hover:border-indigo-500/40"
                )}
              >
                {/* Widget Header Controls */}
                <div className="flex justify-between items-center pb-2 border-b border-zinc-100/50 dark:border-white/5 shrink-0 select-none">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {!isPreview && (
                      <div className="drag-handle text-zinc-400 hover:text-zinc-600 dark:text-zinc-550 dark:hover:text-zinc-400 cursor-grab active:cursor-grabbing p-0.5 rounded flex items-center shrink-0">
                        <GripVertical size={11} />
                      </div>
                    )}
                    <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 truncate">{widget.title}</span>
                  </div>
                  {!isPreview && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteWidget(widget.id);
                      }}
                      className="print-hide p-1 rounded bg-zinc-100 hover:bg-red-500/10 text-zinc-500 hover:text-red-500 dark:bg-zinc-800 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>

                {/* Widget Chart Content */}
                <div className="flex-1 w-full flex items-center justify-center min-h-0 pt-4">
                  {widget.type === 'global_metric' ? (
                    <div className="w-full h-full">
                      <GlobalMetricEmbed
                        config={widget.properties?.metricConfig || { kpiId: '', variant: 'compact' }}
                        editMode={!isPreview}
                      />
                    </div>
                  ) : sourcesLoading ? (
                    <VisualSkeleton type={widget.type} />
                  ) : aggData.length === 0 ? (
                    <div className="text-[10px] text-zinc-400 italic flex items-center gap-1.5">
                      <Info size={12} /> Map visual properties to generate charts.
                    </div>
                  ) : widget.type === 'kpi' ? (
                    <div className="text-center">
                      <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                        {widget.properties.aggregate === 'count' ? 'Total Count' :
                         widget.properties.aggregate === 'sum' ? `Total Sum (${widget.properties.yAxisKey})` :
                         widget.properties.aggregate === 'avg' ? `Average (${widget.properties.yAxisKey})` :
                         widget.properties.aggregate === 'min' ? `Min (${widget.properties.yAxisKey})` :
                         `Max (${widget.properties.yAxisKey})`}
                      </p>
                      <p className="text-4xl font-black text-zinc-950 dark:text-white mt-1">
                        {aggData.reduce((acc, d) => acc + d.value, 0).toLocaleString()}
                      </p>
                    </div>
                  ) : widget.type === 'table' ? (
                    <div className="w-full h-full overflow-y-auto text-[10px]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-zinc-200/50 dark:border-white/5 text-zinc-400 uppercase font-black">
                            <th className="py-1.5 pl-1">Dimension</th>
                            <th className="py-1.5 text-right pr-1">Aggregated Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {aggData.map((d: any) => (
                            <tr key={d.name} className="border-b border-zinc-200/20 dark:border-white/5 text-zinc-700 dark:text-zinc-300">
                              <td className="py-2 pl-1 font-bold">{d.name}</td>
                              <td className="py-2 text-right pr-1 font-mono">{d.value.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="w-full h-full min-h-0 min-w-0">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                        {widget.type === 'bar' ? (
                          <ReBarChart 
                            data={aggData}
                            className="cursor-pointer"
                            onClick={(state) => {
                              if (state && state.activeLabel) {
                                handleChartElementClick(widget.properties.xAxisKey, state.activeLabel);
                              }
                            }}
                          >
                            {(widget.properties.showGridlines ?? true) && <CartesianGrid strokeDasharray="3 3" stroke="#88888820" />}
                            <XAxis dataKey="name" stroke="#888888" fontSize={9} tickLine={false} />
                            <YAxis stroke="#888888" fontSize={9} tickLine={false} />
                            {(widget.properties.showTooltip ?? true) && <Tooltip cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }} contentStyle={{ background: '#18181b', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '10px' }} />}
                            {(widget.properties.showLegend ?? false) && <Legend wrapperStyle={{ fontSize: '9px' }} />}
                            <Bar dataKey="value" fill={widget.properties.color || '#6366f1'} radius={[4, 4, 0, 0]} animationDuration={300} />
                          </ReBarChart>
                        ) : widget.type === 'line' ? (
                          <ReLineChart 
                            data={aggData}
                            className="cursor-pointer"
                            onClick={(state) => {
                              if (state && state.activeLabel) {
                                handleChartElementClick(widget.properties.xAxisKey, state.activeLabel);
                              }
                            }}
                          >
                            {(widget.properties.showGridlines ?? true) && <CartesianGrid strokeDasharray="3 3" stroke="#88888820" />}
                            <XAxis dataKey="name" stroke="#888888" fontSize={9} tickLine={false} />
                            <YAxis stroke="#888888" fontSize={9} tickLine={false} />
                            {(widget.properties.showTooltip ?? true) && <Tooltip cursor={{ stroke: '#3f3f46', strokeWidth: 1 }} contentStyle={{ background: '#18181b', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '10px' }} />}
                            {(widget.properties.showLegend ?? false) && <Legend wrapperStyle={{ fontSize: '9px' }} />}
                            <Line type="monotone" dataKey="value" stroke={widget.properties.color || '#6366f1'} strokeWidth={2} animationDuration={300} />
                          </ReLineChart>
                        ) : widget.type === 'area' ? (
                          <ReAreaChart 
                            data={aggData}
                            className="cursor-pointer"
                            onClick={(state) => {
                              if (state && state.activeLabel) {
                                handleChartElementClick(widget.properties.xAxisKey, state.activeLabel);
                              }
                            }}
                          >
                            {(widget.properties.showGridlines ?? true) && <CartesianGrid strokeDasharray="3 3" stroke="#88888820" />}
                            <XAxis dataKey="name" stroke="#888888" fontSize={9} tickLine={false} />
                            <YAxis stroke="#888888" fontSize={9} tickLine={false} />
                            {(widget.properties.showTooltip ?? true) && <Tooltip cursor={{ stroke: '#3f3f46', strokeWidth: 1 }} contentStyle={{ background: '#18181b', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '10px' }} />}
                            {(widget.properties.showLegend ?? false) && <Legend wrapperStyle={{ fontSize: '9px' }} />}
                            <Area type="monotone" dataKey="value" fill={widget.properties.color || '#6366f1'} stroke={widget.properties.color || '#6366f1'} fillOpacity={0.15} animationDuration={300} />
                          </ReAreaChart>
                        ) : (
                          <RePieChart>
                            <Pie
                              data={aggData}
                              cx="50%"
                              cy="50%"
                              innerRadius={45}
                              outerRadius={65}
                              paddingAngle={3}
                              dataKey="value"
                              onClick={(data) => {
                                if (data && data.name) {
                                  handleChartElementClick(widget.properties.xAxisKey, data.name);
                                }
                              }}
                              className="cursor-pointer"
                              animationDuration={300}
                            >
                              {aggData.map((_: any, index: number) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                              ))}
                            </Pie>
                            {(widget.properties.showTooltip ?? true) && <Tooltip contentStyle={{ background: '#18181b', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '10px' }} />}
                            {(widget.properties.showLegend ?? false) && <Legend wrapperStyle={{ fontSize: '9px' }} />}
                          </RePieChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </ReactGridLayout>
      )}
    </div>
  );
}

const DEFAULT_REPORTS: Report[] = [];



export const ReportManagementSettings: React.FC = () => {
  const { tenant, modules, setBreadcrumbOverride, setIsBuilderFullscreen } = usePlatform();
  const { session, user } = useAuth();
  const { defaultBrandKit } = useBrandKits();

  const brandChartColors = useMemo(() => {
    if (defaultBrandKit?.colors?.chartPalette && defaultBrandKit.colors.chartPalette.length > 0) {
      return defaultBrandKit.colors.chartPalette;
    }
    return COLORS;
  }, [defaultBrandKit]);

  const [savedQueries, setSavedQueries] = useState<any[]>([]);

  useEffect(() => {
    const fetchQueries = async () => {
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        if (!token) return;
        const res = await fetch(`${API_BASE_URL}/api/saved-queries`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenant?.id || 'default'
          }
        });
        if (res.ok) {
          const data = await res.json();
          setSavedQueries(Array.isArray(data) ? data : []);
        }
      } catch {
        // ignore
      }
    };
    if (tenant?.id) fetchQueries();
  }, [tenant?.id, session?.access_token]);

  useEffect(() => {
    return () => {
      setIsBuilderFullscreen(false);
    };
  }, [setIsBuilderFullscreen]);

  const navigate = useNavigate();
  const location = useLocation();

  // Views: 'LIST' | 'BUILDER'
  const [view, setView] = useState<'LIST' | 'BUILDER'>('LIST');

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('mode') === 'builder') {
      setView('BUILDER');
      setIsBuilderFullscreen(true);
    } else {
      setView('LIST');
      setIsBuilderFullscreen(false);
    }
  }, [location.search, setIsBuilderFullscreen]);

  const cacheKey = `reports_${tenant?.id || 'default'}`;
  const [reports, setReports] = useState<Report[]>(() => builderCache.get<Report[]>(cacheKey) || DEFAULT_REPORTS);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));

  const [activeTab, setActiveTab] = useState<'ALL' | 'PUBLISHED' | 'DRAFTS'>('ALL');

  // Creator Modal State
  const [showCreatorModal, setShowCreatorModal] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [generatingAI, setGeneratingAI] = useState(false);
  const [dbReportTemplates, setDbReportTemplates] = useState<any[]>(() => {
    const cached = getCachedTemplateCatalog({ builderType: 'REPORT', includePayload: true }, tenant?.id);
    if (cached?.templates && cached.templates.length > 0) {
      return cached.templates.map((t: any) => {
        const payload = (t.payload || t.schemaPayload || {}) as any;
        return {
          id: t.slug.replace(/^rep-/, ''),
          slug: t.slug,
          name: t.name,
          description: t.description,
          config: payload.config || payload
        };
      });
    }
    return [];
  });

  // Load report templates dynamically from database
  useEffect(() => {
    let isMounted = true;
    const fetchTemplates = async () => {
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const res = await queryTemplateCatalog({ builderType: 'REPORT', includePayload: true }, token, tenant?.id);
        if (isMounted && res.templates && res.templates.length > 0) {
          const mapped = res.templates.map((t: any) => {
            const payload = (t.payload || t.schemaPayload || {}) as any;
            return {
              id: t.slug.replace(/^rep-/, ''),
              slug: t.slug,
              name: t.name,
              description: t.description,
              config: payload.config || payload
            };
          });
          setDbReportTemplates(mapped);
        }
      } catch (err) {
        console.error('Failed to load report templates from DB catalog:', err);
      }
    };
    fetchTemplates();
    return () => {
      isMounted = false;
    };
  }, [session?.access_token, tenant?.id]);

  const activeReportTemplates = useMemo(() => {
    const base = dbReportTemplates.length > 0 ? dbReportTemplates : REPORT_TEMPLATES;
    const sdTemplate = REPORT_TEMPLATES.find(t => t.id === 'service_desk_outcomes');
    if (sdTemplate && !base.some((t: any) => t.id === 'service_desk_outcomes')) {
      return [sdTemplate, ...base];
    }
    return base;
  }, [dbReportTemplates]);

  // Builder States
  const [currentReport, setCurrentReport] = useState<Report | null>(null);
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [deletingReport, setDeletingReport] = useState<Report | null>(null);
  const [embeddingReport, setEmbeddingReport] = useState<Report | null>(null);
  const [isReportDirty, setIsReportDirty] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [leftPanelWidth, setLeftPanelWidth] = useState(272);
  const [rightPanelWidth, setRightPanelWidth] = useState(320);
  const [resizingPanel, setResizingPanel] = useState<'left' | 'right' | null>(null);

  const startPanelResize = (panel: 'left' | 'right', e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = panel === 'left' ? leftPanelWidth : rightPanelWidth;
    setResizingPanel(panel);

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = panel === 'left'
        ? moveEvent.clientX - startX
        : startX - moveEvent.clientX;
      if (panel === 'left') {
        setLeftPanelWidth(Math.min(480, Math.max(220, startWidth + delta)));
      } else {
        setRightPanelWidth(Math.min(520, Math.max(260, startWidth + delta)));
      }
    };

    const onMouseUp = () => {
      setResizingPanel(null);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };
  const serializedReportState = useMemo(() => {
    if (!currentReport) return null;
    return JSON.stringify({
      name: currentReport.name,
      description: currentReport.description,
      config: currentReport.config
    });
  }, [currentReport?.name, currentReport?.description, currentReport?.config]);
  const baselineReportSnapshotRef = React.useRef<string | null>(null);
  const lastReportIdRef = React.useRef<string | null>(null);

  // Track report modifications via baseline snapshot keyed by report id
  useEffect(() => {
    if (!currentReport || serializedReportState === null) {
      baselineReportSnapshotRef.current = null;
      lastReportIdRef.current = null;
      setIsReportDirty(false);
      return;
    }
    if (lastReportIdRef.current !== currentReport.id || baselineReportSnapshotRef.current === null) {
      lastReportIdRef.current = currentReport.id;
      baselineReportSnapshotRef.current = serializedReportState;
      setIsReportDirty(false);
      return;
    }
    setIsReportDirty(serializedReportState !== baselineReportSnapshotRef.current);
  }, [serializedReportState, currentReport?.id]);

  // Update breadcrumb override when currentReport changes
  useEffect(() => {
    if (currentReport) {
      setBreadcrumbOverride('active-report', currentReport.name);
    }
  }, [currentReport, setBreadcrumbOverride]);

  // Slicers & Filtering States
  const [activeFilters, setActiveFilters] = useState<Record<string, any>>({});
  const [isAddingSlicer, setIsAddingSlicer] = useState(false);
  const [newSlicerField, setNewSlicerField] = useState('');

  // Formula / Calculated Fields States
  const [isAddingFormula, setIsAddingFormula] = useState(false);
  const [newFormulaName, setNewFormulaName] = useState('');
  const [newFormulaBody, setNewFormulaBody] = useState('');

  // Relationship Creator States
  const [isAddingRel, setIsAddingRel] = useState(false);
  const [newRelJoinTable, setNewRelJoinTable] = useState('');
  const [newRelPrimaryKey, setNewRelPrimaryKey] = useState('');
  const [newRelForeignKey, setNewRelForeignKey] = useState('');
  const [newRelType, setNewRelType] = useState<'left' | 'inner'>('left');

  const [records, setRecords] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [automations, setAutomations] = useState<any[]>([]);
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [serviceDeskSessions, setServiceDeskSessions] = useState<any[]>([]);
  const [serviceDeskWrapUps, setServiceDeskWrapUps] = useState<any[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);


  // Fetch all reports
  const fetchReports = async () => {
    if (!tenant?.id) return;
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/reports`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setReports(data);
          builderCache.set(cacheKey, data);
        } else {
          setReports(DEFAULT_REPORTS);
          builderCache.set(cacheKey, DEFAULT_REPORTS);
        }
      } else {
        setReports(DEFAULT_REPORTS);
        builderCache.set(cacheKey, DEFAULT_REPORTS);
      }
    } catch (err: any) {
      console.error(err);
      if (!builderCache.has(cacheKey)) {
        setReports(DEFAULT_REPORTS);
      }
    } finally {
      setLoading(false);
    }
  };

  // Fetch helper datasets for charting preview
  const fetchDataSources = async () => {
    if (!tenant?.id) return;
    setSourcesLoading(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const headers = { 'Authorization': `Bearer ${token}`, 'x-tenant-id': tenant.id };

      const [recsRes, memsRes, teamsRes, autosRes, catalogRes, sdSessionsRes, sdWrapUpsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/data/records`, { headers }).then(res => res.json()).catch(() => ({ records: [] as any[] })),
        fetch(`${API_BASE_URL}/api/members`, { headers }).then(res => res.json()).catch(() => [] as any[]),
        fetch(`${API_BASE_URL}/api/teams`, { headers }).then(res => res.json()).catch(() => [] as any[]),
        fetch(`${API_BASE_URL}/api/automations`, { headers }).then(res => res.json()).catch(() => [] as any[]),
        fetch(`${API_BASE_URL}/api/pricing-catalog`, { headers }).then(res => res.json()).catch(() => [] as any[]),
        fetch(`${API_BASE_URL}/api/service-desk/sessions`, { headers }).then(res => res.json()).catch(() => ({ sessions: [] as any[] })),
        fetch(`${API_BASE_URL}/api/service-desk/wrap-ups`, { headers }).then(res => res.json()).catch(() => ({ wrapUps: [] as any[] }))
      ]);

      setRecords(recsRes.records || []);
      setMembers(memsRes || []);
      setTeams(teamsRes || []);
      setAutomations(autosRes || []);
      setCatalogItems(catalogRes || []);

      const normalizedSessions = (sdSessionsRes?.sessions || []).map((s: any) => ({
        ...s,
        site_name: s.siteName || s.site_name || 'Portal',
        channel_type: s.channelType || s.channel_type || 'SITE_CHAT',
        visitor_name: s.visitorName || s.visitor_name || 'Visitor',
        visitor_email: s.visitorEmail || s.visitor_email || '',
        allocated_assignee_type: s.allocatedAssigneeType || s.allocated_assignee_type || 'AI_AGENT',
        allocated_member_name: s.allocatedMemberName || s.allocated_member_name || '',
        allocated_agent_name: s.allocatedAgentName || s.allocated_agent_name || '',
        wrap_up_outcome: s.wrapUpOutcome || s.wrap_up_outcome || 'In Progress',
        wrap_up_topic: s.wrapUpTopic || s.wrap_up_topic || 'Unclassified',
        wrap_up_subtopic: s.wrapUpSubtopic || s.wrap_up_subtopic || '',
        wrap_up_sentiment: s.wrapUpSentiment || s.wrap_up_sentiment || s.sentiment || 'NEUTRAL',
        first_contact_resolution: Boolean(s.firstContactResolution ?? s.first_contact_resolution),
        wrap_up_notes: s.wrapUpNotes || s.wrap_up_notes || s.aiSummary || '',
        wrapped_up_by_name: s.wrappedUpByName || s.wrapped_up_by_name || s.allocatedMemberName || s.allocatedAgentName || '',
        wrapped_up_at: s.wrappedUpAt || s.wrapped_up_at || s.resolvedAt || null,
        handle_duration_seconds: Number(s.handleDurationSeconds ?? s.handle_duration_seconds ?? 0),
        acw_duration_seconds: Number(s.acwDurationSeconds ?? s.acw_duration_seconds ?? 0),
        csat_score: s.csatScore ?? s.csat_score ?? null,
        sla_status: s.slaStatus || s.sla_status || 'ON_TRACK',
        created_at: s.createdAt || s.created_at,
        resolved_at: s.resolvedAt || s.resolved_at
      }));
      setServiceDeskSessions(normalizedSessions);

      const normalizedWrapUps = (sdWrapUpsRes?.wrapUps || []).map((w: any) => ({
        ...w,
        session_id: w.sessionId || w.session_id,
        channel_type: w.channelType || w.channel_type || 'SITE_CHAT',
        site_name: w.siteName || w.site_name || 'Portal',
        first_contact_resolution: Boolean(w.firstContactResolution ?? w.first_contact_resolution),
        wrapped_up_by_type: w.wrappedUpByType || w.wrapped_up_by_type || 'HUMAN_AGENT',
        wrapped_up_by_name: w.wrappedUpByName || w.wrapped_up_by_name || 'Operator',
        handle_duration_seconds: Number(w.handleDurationSeconds ?? w.handle_duration_seconds ?? 0),
        acw_duration_seconds: Number(w.acwDurationSeconds ?? w.acw_duration_seconds ?? 0),
        csat_score: w.csatScore ?? w.csat_score ?? null,
        created_at: w.createdAt || w.created_at
      }));
      setServiceDeskWrapUps(normalizedWrapUps);
    } catch (err) {
    } finally {
      setSourcesLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
    fetchDataSources();
  }, [tenant?.id]);

  useEffect(() => {
    const state = location.state as any;
    if (state?.fromSearch && state?.sql) {
      const draftReport: Report = {
        id: `draft_${Date.now()}`,
        tenantId: tenant?.id || 'default',
        name: state.reportTitle || `${state.searchName || 'Search'} Report`,
        description: `Visual report generated from Saved Search query: ${state.searchName || ''}`,
        status: 'Draft',
        config: {
          dataSource: {
            type: 'saved_query',
            querySql: state.sql,
            tables: ['records']
          },
          widgets: [
            {
              id: `widget-${Date.now()}-1`,
              type: 'kpi',
              title: 'Total Matches',
              w: 4,
              properties: { xAxisKey: 'id', yAxisKey: 'id', aggregate: 'count', color: brandChartColors[0] }
            },
            {
              id: `widget-${Date.now()}-2`,
              type: 'table',
              title: state.searchName ? `${state.searchName} Records` : 'Search Query Records',
              w: 8,
              properties: { xAxisKey: 'id', yAxisKey: 'id', aggregate: 'count', color: brandChartColors[1] }
            }
          ]
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: user?.email || 'Admin'
      };
      setCurrentReport(draftReport);
      setSelectedWidgetId(null);
      setIsPreview(false);
      setIsReportDirty(true);
      navigate('?mode=builder', { replace: true });
      toast.success('Generated report draft from Search!');
    }
  }, [location.state, tenant?.id, user?.email, brandChartColors]);

  const [searchQuery, setSearchQuery] = useState('');

  const filteredReports = useMemo(() => {
    return reports.filter(r => {
      const matchesSearch = r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (r.description && r.description.toLowerCase().includes(searchQuery.toLowerCase()));
      if (!matchesSearch) return false;
      if (activeTab === 'PUBLISHED') return r.status === 'Published';
      if (activeTab === 'DRAFTS') return r.status === 'Draft';
      return true;
    });
  }, [reports, activeTab, searchQuery]);

  // Create report handlers (Draft-first: populate editor state without saving until user hits Save)
  const handleCreateBlank = () => {
    if (!tenant?.id) return;
    const draftReport: Report = {
      id: `draft_${Date.now()}`,
      tenantId: tenant.id,
      name: 'Untitled Report',
      description: '',
      status: 'Draft',
      config: {
        dataSource: { type: 'local', tables: ['records'] },
        widgets: []
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: user?.email || 'Admin'
    };
    setCurrentReport(draftReport);
    setSelectedWidgetId(null);
    setIsPreview(false);
    setIsReportDirty(false);
    setReportDetailsModalMode('create');
    navigate('?mode=builder');
    setShowCreatorModal(false);
  };

  const handleCreateTemplate = async (template: { id?: string; slug?: string; name: string; description: string; config: any }) => {
    if (!tenant?.id) return;
    let config = template.config;
    if (!config || !config.widgets || config.widgets.length === 0) {
      const templateId = template.slug || template.id;
      if (templateId) {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const full = await getTemplateById(templateId, token, tenant?.id);
        if (full?.payload) {
          config = full.payload.config || full.payload;
        }
      }
    }
    const draftReport: Report = {
      id: `draft_${Date.now()}`,
      tenantId: tenant.id,
      name: template.name,
      description: template.description || 'Report built from template.',
      status: 'Draft',
      config: config || { dataSource: { type: 'local', tables: ['records'] }, widgets: [] },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: user?.email || 'Admin'
    };
    setCurrentReport(draftReport);
    setSelectedWidgetId(null);
    setIsPreview(false);
    setIsReportDirty(true);
    navigate('?mode=builder');
    setShowCreatorModal(false);
    toast.success(`Loaded "${template.name}" template into editor draft`);
  };

  const handleCreateAI = async (customPrompt?: string) => {
    const promptToUse = customPrompt || aiPrompt;
    if (!tenant?.id || !promptToUse.trim()) return;
    setGeneratingAI(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const aiResponse = await fetch(`${API_BASE_URL}/api/reports/ai-builder`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify({ prompt: promptToUse })
      });
      if (!aiResponse.ok) throw new Error('AI builder failed to generate report');
      const aiResult = await aiResponse.json();

      const draftReport: Report = {
        id: `draft_${Date.now()}`,
        tenantId: tenant.id,
        name: aiResult.name || 'AI Generated Report',
        description: aiResult.description || 'Report automatically drafted by AI.',
        status: 'Draft',
        config: aiResult.config || { dataSource: { type: 'local', tables: ['records'] }, widgets: [] },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: user?.email || 'Aurora AI'
      };
      setCurrentReport(draftReport);
      setSelectedWidgetId(null);
      setIsPreview(false);
      setIsReportDirty(true);
      navigate('?mode=builder');
      setShowCreatorModal(false);
      setAiPrompt('');
      toast.success('AI Report generated into editor draft!');
    } catch (err: any) {
      toast.error(err.message || 'Error generating AI report');
    } finally {
      setGeneratingAI(false);
    }
  };

  // Delete report confirmation handler
  const confirmDeleteReport = async () => {
    if (!tenant?.id || !deletingReport) return;
    const { id } = deletingReport;
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      
      await TrashService.softDelete({
        tenantId: tenant.id,
        token,
        itemType: 'REPORT',
        itemId: id,
        title: deletingReport.name,
        subtitle: deletingReport.description || `Report Dashboard`,
        payload: deletingReport
      });

      const res = await fetch(`${API_BASE_URL}/api/reports/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (!res.ok) throw new Error('Failed to delete report');
      setReports(prev => prev.filter(r => r.id !== id));
      toast.success('Report moved to Recycling Bin');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete report');
    } finally {
      setDeletingReport(null);
    }
  };


  const [reportDetailsModalMode, setReportDetailsModalMode] = useState<'create' | 'edit' | null>(null);
  const reportDetailsGuard = useArtifactDetailsGuard('Report', currentReport?.name || '');

  const reportLifecycle = useStudioLifecycle({
    studioType: 'report',
    artifactId: currentReport?.id ? String(currentReport.id) : null,
    artifactName: currentReport?.name || 'Untitled Report',
    isDirty: isReportDirty,
    getSnapshot: () => currentReport || {},
    onApplySnapshot: (snap: any) => {
      if (snap) setCurrentReport(snap);
    },
    onPersistDraft: async () => {
      await handleSaveReport('Draft');
    },
    onAfterDeploy: async () => {
      await handleSaveReport('Published');
    },
  });

  // Save Report changes from Builder Canvas
  const handleSaveReport = async (
    statusOverride?: 'Draft' | 'Published',
    override?: StudioArtifactDetailsValues
  ) => {
    if (!tenant?.id || !currentReport) return;
    if (!override) {
      const ok = reportDetailsGuard.ensureNamed(
        statusOverride === 'Published' ? 'publishing' : 'saving',
        (vals) => {
          void handleSaveReport(statusOverride, vals);
        }
      );
      if (!ok) return;
    }
    const effectiveName = (override?.name ?? currentReport.name).trim();
    const effectiveDescription = override?.description ?? currentReport.description ?? '';
    setSavingReport(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const updatedStatus = statusOverride || currentReport.status;
      const isNew = !currentReport.id || currentReport.id.startsWith('draft_') || currentReport.id === 'new';

      const url = isNew ? `${API_BASE_URL}/api/reports` : `${API_BASE_URL}/api/reports/${currentReport.id}`;
      const method = isNew ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify({
          name: effectiveName,
          description: effectiveDescription,
          config: currentReport.config,
          status: updatedStatus,
          createdBy: currentReport.createdBy || user?.email || 'Admin'
        })
      });
      if (!res.ok) throw new Error('Failed to save report');
      const savedReport = await res.json();
      setCurrentReport(savedReport);
      baselineReportSnapshotRef.current = serializedReportState;
      setIsReportDirty(false);
      if (isNew) {
        setReports(prev => [savedReport, ...prev.filter(r => r.id !== currentReport.id)]);
      } else {
        setReports(prev => prev.map(r => r.id === savedReport.id ? savedReport : r));
      }
      toast.success(statusOverride ? `Report published!` : 'Report draft saved successfully.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save report changes');
    } finally {
      setSavingReport(false);
    }
  };


  // Evaluate user formulas against active row database fields
  const evaluateFormulaOnRow = (formula: string, row: any): any => {
    try {
      // Replace {field_id} references in the formula with values from the row
      const expression = formula.replace(/\{([\w\.\:-]+)\}/g, (_, fieldId) => {
        const val = row[fieldId];
        if (val === undefined || val === null) return '""';
        if (typeof val === 'number' || typeof val === 'boolean') return String(val);
        return `"${String(val).replace(/"/g, '\\"')}"`;
      });

      const formulaContext = createFormulaContext();
      const func = new Function(...Object.keys(formulaContext), `return ${expression}`);
      const result = func(...Object.values(formulaContext));
      
      if (typeof result === 'number') {
        return Number.isInteger(result) ? result : Number(result.toFixed(2));
      }
      return result ?? '';
    } catch (err) {
      console.error("Formula eval error:", err);
      return '#ERROR!';
    }
  };

  // Retrieve raw data array based on active table config (including relationships)
  const getRawDataset = (tables: string[]): any[] => {
    if (!tables || tables.length === 0) return [];
    const t = tables[0];
    
    // Get primary table dataset
    const rawData = (() => {
      if (t === 'records') return records;
      if (t.startsWith('module:')) {
        const moduleId = t.split(':')[1];
        return records.filter(r => r.moduleId === moduleId).map(r => {
          return {
            id: r.id,
            status: r.status,
            created_at: r.createdAt || r.created_at,
            ...(r.data || {})
          };
        });
      }
      if (t === 'tenant_members') return members;
      if (t === 'teams') return teams;
      if (t === 'automations') return automations;
      if (t === 'catalog_items') return catalogItems;
      if (t === 'service_desk_sessions') return serviceDeskSessions;
      if (t === 'service_desk_wrap_ups') return serviceDeskWrapUps;
      
      // Fallback: Mock external source pipeline if external
      if (currentReport?.config.dataSource.type === 'external') {
        return [
          { id: '1', status: 'Prospecting', source: 'Webinar', value: 12000, date: 'Jul 1' },
          { id: '2', status: 'Qualification', source: 'Cold Outbound', value: 18000, date: 'Jul 3' },
          { id: '3', status: 'Closed Won', source: 'Webinar', value: 45000, date: 'Jul 5' },
          { id: '4', status: 'Negotiation', source: 'Partner Referral', value: 25000, date: 'Jul 8' },
          { id: '5', status: 'Closed Won', source: 'Google Ads', value: 30000, date: 'Jul 10' }
        ];
      }
      return [];
    })();

    const relationships = currentReport?.config.dataSource.relationships || [];
    if (relationships.length === 0 || rawData.length === 0) {
      return rawData;
    }

    // Helper to get dataset of a joined table
    const getJoinDataset = (joinTable: string): any[] => {
      if (joinTable === 'records') return records;
      if (joinTable.startsWith('module:')) {
        const moduleId = joinTable.split(':')[1];
        return records.filter(r => r.moduleId === moduleId).map(r => {
          return {
            id: r.id,
            status: r.status,
            created_at: r.createdAt || r.created_at,
            ...(r.data || {})
          };
        });
      }
      if (joinTable === 'tenant_members') return members;
      if (joinTable === 'teams') return teams;
      if (joinTable === 'automations') return automations;
      if (joinTable === 'catalog_items') return catalogItems;
      if (joinTable === 'service_desk_sessions') return serviceDeskSessions;
      if (joinTable === 'service_desk_wrap_ups') return serviceDeskWrapUps;
      return [];
    };

    // Perform joins
    let joinedData = [...rawData];

    relationships.forEach(rel => {
      const joinDataset = getJoinDataset(rel.joinTable);
      
      let tableKey = rel.joinTable;
      if (tableKey.startsWith('module:')) {
        const moduleId = tableKey.split(':')[1];
        const m = modules.find((mod: any) => mod.id === moduleId);
        tableKey = m ? m.name.toLowerCase().replace(/\s+/g, '_') : moduleId;
      }

      joinedData = joinedData.map(primaryRow => {
        // Find matching record in joinDataset
        const primaryVal = primaryRow[rel.primaryKey];
        const matchingRecord = joinDataset.find(joinRow => {
          const joinVal = joinRow[rel.foreignKey];
          if (primaryVal === undefined || primaryVal === null || joinVal === undefined || joinVal === null) return false;
          return String(primaryVal).trim() === String(joinVal).trim();
        });

        // Merge fields with prefix, e.g. tenant_members.first_name
        const mergedFields: Record<string, any> = {};
        if (matchingRecord) {
          Object.entries(matchingRecord).forEach(([k, v]) => {
            mergedFields[`${tableKey}.${k}`] = v;
          });
        } else {
          // LEFT join initialization with null values
          const joinFields = getAvailableFields([rel.joinTable]);
          joinFields.forEach(f => {
            mergedFields[`${tableKey}.${f.name}`] = null;
          });
        }

        return {
          ...primaryRow,
          ...mergedFields,
          __hadMatch: !!matchingRecord
        };
      });

      if (rel.type === 'inner') {
        joinedData = joinedData.filter(row => (row as any).__hadMatch);
      }
    });

    // Evaluate calculated fields
    const calculatedFields = currentReport?.config.calculatedFields || [];
    if (calculatedFields.length > 0) {
      joinedData = joinedData.map(row => {
        const evaluatedRow = { ...row };
        calculatedFields.forEach(cf => {
          evaluatedRow[cf.name] = evaluateFormulaOnRow(cf.formula, row);
        });
        return evaluatedRow;
      });
    }

    return joinedData;
  };

  // Returns matching fields list for selected database tables (including relationships)
  const getAvailableFields = (tables: string[], relationships: TableRelationship[] = []): Array<{ name: string; type: string }> => {
    if (!tables || tables.length === 0) return [];
    
    const getFieldsForTable = (t: string): Array<{ name: string; type: string }> => {
      if (t.startsWith('module:')) {
        const moduleId = t.split(':')[1];
        const targetModule = modules.find((m: any) => m.id === moduleId);
        if (targetModule) {
          const flat = flattenFields(targetModule.layout || []);
          return [
            { name: 'id', type: 'text' },
            { name: 'status', type: 'text' },
            { name: 'created_at', type: 'date' },
            ...flat.map((f: any) => ({ name: f.name || f.id || '', type: f.type || 'text' }))
          ];
        }
      }
      if (t === 'records') {
        return [
          { name: 'id', type: 'text' },
          { name: 'status', type: 'text' },
          { name: 'module_id', type: 'text' },
          { name: 'created_at', type: 'date' }
        ];
      }
      if (t === 'tenant_members') {
        return [
          { name: 'id', type: 'text' },
          { name: 'first_name', type: 'text' },
          { name: 'family_name', type: 'text' },
          { name: 'role_id', type: 'text' },
          { name: 'status', type: 'text' }
        ];
      }
      if (t === 'teams') {
        return [
          { name: 'id', type: 'text' },
          { name: 'name', type: 'text' },
          { name: 'description', type: 'text' }
        ];
      }
      if (t === 'automations') {
        return [
          { name: 'id', type: 'text' },
          { name: 'name', type: 'text' },
          { name: 'trigger_type', type: 'text' },
          { name: 'enabled', type: 'boolean' }
        ];
      }
      if (t === 'catalog_items') {
        return [
          { name: 'id', type: 'text' },
          { name: 'name', type: 'text' },
          { name: 'type', type: 'text' },
          { name: 'base_price', type: 'number' }
        ];
      }
      if (t === 'service_desk_sessions') {
        return [
          { name: 'id', type: 'text' },
          { name: 'channel_type', type: 'text' },
          { name: 'site_name', type: 'text' },
          { name: 'status', type: 'text' },
          { name: 'priority', type: 'text' },
          { name: 'visitor_name', type: 'text' },
          { name: 'allocated_assignee_type', type: 'text' },
          { name: 'allocated_member_name', type: 'text' },
          { name: 'allocated_agent_name', type: 'text' },
          { name: 'wrap_up_outcome', type: 'text' },
          { name: 'wrap_up_topic', type: 'text' },
          { name: 'wrap_up_subtopic', type: 'text' },
          { name: 'wrap_up_sentiment', type: 'text' },
          { name: 'first_contact_resolution', type: 'boolean' },
          { name: 'wrapped_up_by_name', type: 'text' },
          { name: 'handle_duration_seconds', type: 'number' },
          { name: 'acw_duration_seconds', type: 'number' },
          { name: 'csat_score', type: 'number' },
          { name: 'sla_status', type: 'text' },
          { name: 'created_at', type: 'date' },
          { name: 'resolved_at', type: 'date' }
        ];
      }
      if (t === 'service_desk_wrap_ups') {
        return [
          { name: 'id', type: 'text' },
          { name: 'session_id', type: 'text' },
          { name: 'channel_type', type: 'text' },
          { name: 'site_name', type: 'text' },
          { name: 'outcome', type: 'text' },
          { name: 'topic', type: 'text' },
          { name: 'subtopic', type: 'text' },
          { name: 'sentiment', type: 'text' },
          { name: 'first_contact_resolution', type: 'boolean' },
          { name: 'wrapped_up_by_type', type: 'text' },
          { name: 'wrapped_up_by_name', type: 'text' },
          { name: 'handle_duration_seconds', type: 'number' },
          { name: 'acw_duration_seconds', type: 'number' },
          { name: 'csat_score', type: 'number' },
          { name: 'created_at', type: 'date' }
        ];
      }
      // External source mock fields
      return [
        { name: 'id', type: 'text' },
        { name: 'status', type: 'text' },
        { name: 'source', type: 'text' },
        { name: 'value', type: 'number' },
        { name: 'date', type: 'date' }
      ];
    };

    const primaryFields = getFieldsForTable(tables[0]);
    const joinedFields: Array<{ name: string; type: string }> = [];

    relationships.forEach(rel => {
      const relFields = getFieldsForTable(rel.joinTable);
      relFields.forEach(f => {
        let tableKey = rel.joinTable;
        if (tableKey.startsWith('module:')) {
          const moduleId = tableKey.split(':')[1];
          const m = modules.find((mod: any) => mod.id === moduleId);
          tableKey = m ? m.name.toLowerCase().replace(/\s+/g, '_') : moduleId;
        }
        joinedFields.push({
          name: `${tableKey}.${f.name}`,
          type: f.type
        });
      });
    });

    const calculatedFields = currentReport?.config.calculatedFields || [];
    const calculatedSchemaFields = calculatedFields.map(cf => ({
      name: cf.name,
      type: 'number (calculated)'
    }));

    return [...primaryFields, ...joinedFields, ...calculatedSchemaFields];
  };

  // Retrieve distinct values for a database field (slicer values)
  const getUniqueValuesForField = (field: string): any[] => {
    if (!currentReport) return [];
    const rawData = getRawDataset(currentReport.config.dataSource.tables);
    const values = rawData.map(row => row[field]).filter(val => val !== undefined && val !== null && val !== '');
    return Array.from(new Set(values));
  };

  // Compute aggregation data array for Recharts
  const getAggregatedData = (widget: ReportWidget): any[] => {
    const rawData = getRawDataset(currentReport?.config.dataSource.tables || []);
    if (!rawData || rawData.length === 0) return [];

    // Apply active global filters
    const filteredData = rawData.filter(row => {
      return Object.entries(activeFilters).every(([field, selectedValue]) => {
        if (selectedValue === undefined || selectedValue === null || selectedValue === '') return true;
        return String(row[field]) === String(selectedValue);
      });
    });

    const xAxisKey = widget.properties.xAxisKey || 'id';
    const { yAxisKey, aggregate } = widget.properties;

    const groupMap: Record<string, any[]> = {};
    filteredData.forEach(item => {
      // Resolve value safely
      let keyVal = item[xAxisKey];
      if (keyVal === undefined || keyVal === null) keyVal = 'Unspecified';
      if (typeof keyVal === 'boolean') keyVal = keyVal ? 'True' : 'False';
      
      if (!groupMap[keyVal]) groupMap[keyVal] = [];
      groupMap[keyVal].push(item);
    });

    const aggregated = Object.entries(groupMap).map(([key, items]) => {
      let metricValue = 0;
      if (aggregate === 'count') {
        metricValue = items.length;
      } else {
        const numericValues = items
          .map(item => {
            const val = parseFloat(item[yAxisKey]);
            return isNaN(val) ? 0 : val;
          });

        if (aggregate === 'sum') {
          metricValue = numericValues.reduce((acc, v) => acc + v, 0);
        } else if (aggregate === 'avg') {
          metricValue = numericValues.length > 0 
            ? numericValues.reduce((acc, v) => acc + v, 0) / numericValues.length 
            : 0;
        } else if (aggregate === 'min') {
          metricValue = numericValues.length > 0 ? Math.min(...numericValues) : 0;
        } else if (aggregate === 'max') {
          metricValue = numericValues.length > 0 ? Math.max(...numericValues) : 0;
        }
      }

      return {
        name: key,
        value: metricValue
      };
    });

    return aggregated;
  };

  // Widget management in Builder
  const handleAddWidget = (type: ReportWidget['type']) => {
    if (!currentReport) return;
    const fields = getAvailableFields(
      currentReport.config.dataSource.tables,
      currentReport.config.dataSource.relationships || []
    );
    const defaultX = fields[0]?.name || 'id';
    const defaultY = fields[1]?.name || 'id';

    const newWidget: ReportWidget = {
      id: `widget-${Date.now()}`,
      type,
      title: type === 'global_metric' ? 'Global Metric KPI' : `New ${type.toUpperCase()} Visual`,
      w: type === 'table' || type === 'area' ? 12 : type === 'global_metric' ? 4 : 6,
      h: type === 'kpi' || type === 'global_metric' ? 3 : type === 'table' ? 6 : 5,
      x: 0,
      y: Infinity,
      properties: {
        xAxisKey: defaultX,
        yAxisKey: defaultY,
        aggregate: 'count',
        color: COLORS[currentReport.config.widgets.length % COLORS.length],
        showGridlines: true,
        showLegend: false,
        showTooltip: true,
        ...(type === 'global_metric' ? { metricConfig: { kpiId: '', variant: 'compact' as const } } : {})
      }
    };

    setCurrentReport(prev => {
      if (!prev) return null;
      return {
        ...prev,
        config: {
          ...prev.config,
          widgets: [...prev.config.widgets, newWidget]
        }
      };
    });
    setSelectedWidgetId(newWidget.id);
    toast.success(`${type} widget added to layout.`);
  };

  const handleUpdateWidget = (widgetId: string, updatedProps: Partial<ReportWidget>) => {
    setCurrentReport(prev => {
      if (!prev) return null;
      const widgets = prev.config.widgets.map(w => {
        if (w.id === widgetId) {
          return { ...w, ...updatedProps };
        }
        return w;
      });
      return {
        ...prev,
        config: { ...prev.config, widgets }
      };
    });
  };

  const handleDeleteWidget = (widgetId: string) => {
    setCurrentReport(prev => {
      if (!prev) return null;
      return {
        ...prev,
        config: {
          ...prev.config,
          widgets: prev.config.widgets.filter(w => w.id !== widgetId)
        }
      };
    });
    if (selectedWidgetId === widgetId) {
      setSelectedWidgetId(null);
    }
    toast.success('Widget removed from layout.');
  };

  const handleAddRelationship = (joinTable: string, primaryKey: string, foreignKey: string, type: 'left' | 'inner') => {
    if (!currentReport) return;
    const newRel: TableRelationship = {
      id: `rel-${Date.now()}`,
      joinTable,
      primaryKey,
      foreignKey,
      type
    };

    setCurrentReport(prev => {
      if (!prev) return null;
      const relationships = prev.config.dataSource.relationships || [];
      return {
        ...prev,
        config: {
          ...prev.config,
          dataSource: {
            ...prev.config.dataSource,
            relationships: [...relationships, newRel]
          }
        }
      };
    });
    toast.success('Join relationship added.');
  };

  const handleDeleteRelationship = (relId: string) => {
    if (!currentReport) return;
    setCurrentReport(prev => {
      if (!prev) return null;
      const relationships = prev.config.dataSource.relationships || [];
      return {
        ...prev,
        config: {
          ...prev.config,
          dataSource: {
            ...prev.config.dataSource,
            relationships: relationships.filter(r => r.id !== relId)
          }
        }
      };
    });
    toast.success('Join relationship removed.');
  };
  const handleAddSlicer = (field: string) => {
    if (!currentReport || !field) return;
    const slicers = currentReport.config.slicers || [];
    if (slicers.includes(field)) {
      toast.error('This field is already added as a slicer.');
      return;
    }
    setCurrentReport(prev => {
      if (!prev) return null;
      return {
        ...prev,
        config: {
          ...prev.config,
          slicers: [...slicers, field]
        }
      };
    });
    setIsAddingSlicer(false);
    toast.success('Slicer added to dashboard.');
  };

  const handleDeleteSlicer = (field: string) => {
    if (!currentReport) return;
    const slicers = currentReport.config.slicers || [];
    
    // Clear its active filter if it exists
    if (activeFilters[field]) {
      setActiveFilters(prev => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }

    setCurrentReport(prev => {
      if (!prev) return null;
      return {
        ...prev,
        config: {
          ...prev.config,
          slicers: slicers.filter(s => s !== field)
        }
      };
    });
    toast.success('Slicer removed from dashboard.');
  };

  const handleSlicerChange = (field: string, value: any) => {
    setActiveFilters(prev => {
      if (!value) {
        const next = { ...prev };
        delete next[field];
        return next;
      }
      return {
        ...prev,
        [field]: value
      };
    });
  };

  const handleChartElementClick = (field: string, value: any) => {
    setActiveFilters(prev => {
      if (prev[field] === value) {
        const next = { ...prev };
        delete next[field];
        return next;
      }
      return {
        ...prev,
        [field]: value
      };
    });
    toast.success(`Filtered dashboard by ${field.split('.').pop()}: ${value}`);
  };
  const handleAddCalculatedField = (name: string, formula: string) => {
    if (!currentReport || !name || !formula) return;
    const sanitizedName = name.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^\w]/g, '');
    if (!sanitizedName) {
      toast.error('Invalid calculated field name.');
      return;
    }

    const calculatedFields = currentReport.config.calculatedFields || [];
    if (calculatedFields.some(cf => cf.name === sanitizedName)) {
      toast.error('A calculated field with this name already exists.');
      return;
    }

    // Basic dry-run validation on mock row
    try {
      const formulaContext = createFormulaContext();
      // Replace {fieldId} with mock value 0/empty to verify syntax compiles
      const testExpression = formula.replace(/\{([\w\.\:-]+)\}/g, '0');
      const func = new Function(...Object.keys(formulaContext), `return ${testExpression}`);
      func(...Object.values(formulaContext));
    } catch (err: any) {
      toast.error(`Formula validation failed: ${err.message}`);
      return;
    }

    const newCF: CalculatedField = {
      id: `cf-${Date.now()}`,
      name: sanitizedName,
      formula
    };

    setCurrentReport(prev => {
      if (!prev) return null;
      return {
        ...prev,
        config: {
          ...prev.config,
          calculatedFields: [...calculatedFields, newCF]
        }
      };
    });
    setIsAddingFormula(false);
    setNewFormulaName('');
    setNewFormulaBody('');
    toast.success(`Calculated field ${sanitizedName} created.`);
  };

  const handleDeleteCalculatedField = (cfId: string) => {
    if (!currentReport) return;
    const calculatedFields = currentReport.config.calculatedFields || [];
    const fieldToDelete = calculatedFields.find(cf => cf.id === cfId);

    setCurrentReport(prev => {
      if (!prev) return null;
      return {
        ...prev,
        config: {
          ...prev.config,
          calculatedFields: calculatedFields.filter(cf => cf.id !== cfId)
        }
      };
    });
    
    // Clear selectedWidgetId if it depends on this calculated field
    if (selectedWidget && (selectedWidget.properties.xAxisKey === fieldToDelete?.name || selectedWidget.properties.yAxisKey === fieldToDelete?.name)) {
      setSelectedWidgetId(null);
    }

    toast.success('Calculated field removed.');
  };

  const selectedWidget = currentReport?.config.widgets.find(w => w.id === selectedWidgetId);
  const availableFields = getAvailableFields(
    currentReport?.config.dataSource.tables || [],
    currentReport?.config.dataSource.relationships || []
  );

  const layout = useMemo(() => {
    return (currentReport?.config.widgets || []).map((w, index) => {
      const defaultH = w.type === 'kpi' ? 3 : w.type === 'table' ? 6 : 5;
      const x = w.x !== undefined ? w.x : (index % 2 === 0 ? 0 : 6);
      const y = w.y !== undefined ? w.y : Math.floor(index / 2) * 5;
      const h = w.h !== undefined ? w.h : defaultH;

      return {
        i: w.id,
        x,
        y,
        w: w.w || 6,
        h,
        minW: w.type === 'kpi' ? 2 : 4,
        minH: w.type === 'kpi' ? 2 : 3
      };
    });
  }, [currentReport?.config.widgets]);

  const handleLayoutChange = (newLayout: any[]) => {
    if (!currentReport) return;
    
    let hasChanged = false;
    const updatedWidgets = currentReport.config.widgets.map(w => {
      const match = newLayout.find(l => l.i === w.id);
      if (match) {
        if (w.x !== match.x || w.y !== match.y || w.w !== match.w || w.h !== match.h) {
          hasChanged = true;
          return {
            ...w,
            x: match.x,
            y: match.y,
            w: match.w,
            h: match.h
          };
        }
      }
      return w;
    });

    if (hasChanged) {
      setCurrentReport(prev => {
        if (!prev) return null;
        return {
          ...prev,
          config: {
            ...prev.config,
            widgets: updatedWidgets
          }
        };
      });
    }
  };



  return (
    <div className="w-full h-full relative z-10 flex flex-col min-h-0">
      {view === 'LIST' ? (
        <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
          <PageHeader
            title="Reports"
            description="Build, customize, publish, and embed custom analytics dashboards across platform modules."
            actions={
              <Button onClick={() => setShowCreatorModal(true)} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer">
                <Plus size={16} />
                <span>Create</span>
              </Button>
            }
          />

          <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
            {/* Search & Filter Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
                <input
                  type="text"
                  placeholder="Search reports..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 w-full sm:w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition-all text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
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

              <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'PUBLISHED', label: 'Published' },
                  { id: 'DRAFTS', label: 'Drafts' }
                ].map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setActiveTab(mode.id as any)}
                    className={cn(
                      'px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer',
                      activeTab === mode.id
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

          {loading ? (
            <BuilderLibraryLoader icon={BarChart2} label="Loading reports..." />
          ) : filteredReports.length === 0 ? (
            <EmptyState
              icon={BarChart2}
              title="No reports found"
              description="Design visual analytics dashboards, real-time telemetry charts, and scheduled report exports."
              action={{
                label: "Create",
                onClick: () => setShowCreatorModal(true)
              }}
            />
          ) : (
            <BuilderLibraryGrid>
              {filteredReports.map((report) => {
                const widgetsCount = report.config?.widgets?.length || 0;
                return (
                  <BuilderLibraryCard
                    key={report.id}
                    onClick={() => {
                      setCurrentReport(report);
                      setSelectedWidgetId(null);
                      setIsPreview(false);
                      navigate('?mode=builder');
                    }}
                    icon={<BarChart2 size={16} />}
                    title={report.name}
                    description={report.description || 'No description provided.'}
                    badge={
                      <span
                        className={cn(
                          'text-[10px] font-medium px-2 py-0.5 rounded-full border',
                          report.status === 'Published'
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-500/20'
                            : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-500/20'
                        )}
                      >
                        {report.status}
                      </span>
                    }
                    actions={
                      <>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEmbeddingReport(report);
                          }}
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                          title="Embed in Workspace Page"
                        >
                          <Layout size={14} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingReport(report);
                          }}
                          className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Delete Report"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    }
                    footerLeft={
                      <span className="inline-flex items-center gap-1.5">
                        <BarChart2 size={11} className="text-zinc-400" />
                        <span>
                          {widgetsCount} {widgetsCount === 1 ? 'widget' : 'widgets'}
                        </span>
                      </span>
                    }
                    footerRight={
                      report.updatedAt ? new Date(report.updatedAt).toLocaleDateString() : undefined
                    }
                  />
                );
              })}
            </BuilderLibraryGrid>
          )}

          {/* Creation modal options */}
          <NewReportModal
            isOpen={showCreatorModal}
            onClose={() => setShowCreatorModal(false)}
            onSelectBlank={handleCreateBlank}
            onSelectTemplate={(template) => {
              setShowCreatorModal(false);
              handleCreateTemplate(template);
            }}
            onGenerateAI={(prompt) => {
              handleCreateAI(prompt);
            }}
            templates={activeReportTemplates}
            generatingAI={generatingAI}
          />

          {/* Premium Delete Confirmation Modal */}
          <DeleteConfirmationModal
            isOpen={Boolean(deletingReport)}
            onClose={() => setDeletingReport(null)}
            onConfirm={confirmDeleteReport}
            title="Delete Report Dashboard"
            description="Are you sure you want to delete this report dashboard? It will be moved to the Recycling Bin."
            itemName={deletingReport?.name}
          />
        </div>
      </div>
    ) : (

        /* VISUAL BUILDER CANVAS (Unified Floating Overlay) */
        currentReport && (
          <BuilderOverlayShell
            isOpen={Boolean(currentReport)}
            loaderLabel="Loading Report Studio..."
            loaderIcon={BarChart2}
            onBackdropClick={() => {
              if (isReportDirty) setShowUnsavedConfirm(true);
              else {
                setIsBuilderFullscreen(false);
                navigate('?');
                fetchReports();
              }
            }}
            onEscape={
              showUnsavedConfirm
                ? undefined
                : () => {
                    if (isReportDirty) setShowUnsavedConfirm(true);
                    else {
                      setIsBuilderFullscreen(false);
                      navigate('?');
                      fetchReports();
                    }
                  }
            }
          >
          <div className="flex flex-col h-full w-full bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
            <style dangerouslySetInnerHTML={{ __html: `
              @media print {
                body * {
                  visibility: hidden !important;
                }
                #report-print-area, #report-print-area * {
                  visibility: visible !important;
                }
                #report-print-area {
                  position: absolute !important;
                  left: 0 !important;
                  top: 0 !important;
                  width: 100% !important;
                  height: auto !important;
                  padding: 24px !important;
                  background: white !important;
                  color: black !important;
                  overflow: visible !important;
                }
                .print-hide {
                  display: none !important;
                }
                .dark #report-print-area {
                  background: white !important;
                  color: black !important;
                }
              }
            ` }} />
            {/* Unified Google-Style Top Toolbar (48px) */}
            <div className="h-12 px-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex justify-between items-center gap-2 shrink-0 z-30">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <BarChart2 size={15} />
                </div>
                <span className="hidden md:inline-flex items-center text-sm font-medium text-zinc-500 dark:text-zinc-400 tracking-tight whitespace-nowrap shrink-0">
                  Report Studio
                </span>
                <span className="hidden md:inline text-zinc-300 dark:text-zinc-700 text-sm shrink-0">/</span>
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setReportDetailsModalMode('edit')}
                    title={
                      currentReport.description?.trim()
                        ? `${currentReport.name || 'Untitled Report'} — ${currentReport.description.trim()} (Click to edit details)`
                        : 'Click to edit report name & description'
                    }
                    className="group inline-flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-lg border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700/80 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer min-w-0 max-w-[260px]"
                  >
                    <span className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                      {currentReport.name?.trim() || 'Untitled Report'}
                    </span>
                    <Edit2
                      size={12}
                      className="shrink-0 text-zinc-400 dark:text-zinc-500 opacity-50 group-hover:opacity-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-all"
                    />
                  </button>
                  {isReportDirty && (
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />
                  )}
                  <StudioVersionBadge lifecycle={reportLifecycle} />
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsPreview(!isPreview)}
                  className="gap-1.5 font-medium print-hide text-xs"
                  title={isPreview ? 'Design Mode' : 'Preview Mode'}
                >
                  {isPreview ? <Edit2 size={14} /> : <Eye size={14} />}
                  <span className="hidden xl:inline">{isPreview ? 'Design Mode' : 'Preview Mode'}</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setEmbeddingReport(currentReport)}
                  className="gap-1.5 font-medium print-hide text-xs"
                  title="Embed in Workspace Page"
                >
                  <Layout size={14} />
                  <span className="hidden xl:inline">Embed in Page</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => window.print()}
                  className="gap-1.5 font-medium print-hide text-xs"
                  title="Export PDF"
                >
                  <Printer size={14} />
                  <span className="hidden xl:inline">Export PDF</span>
                </Button>

                <BuilderSaveButton
                  onClick={() => handleSaveReport('Draft')}
                  hasChanges={isReportDirty}
                  isSaving={savingReport}
                  variant="secondary"
                />

                <StudioLifecycleToolbar lifecycle={reportLifecycle} showStatusPill={false} />

                <button
                  type="button"
                  onClick={() => {
                    if (isReportDirty) {
                      setShowUnsavedConfirm(true);
                    } else {
                      setIsBuilderFullscreen(false);
                      navigate('?');
                      fetchReports();
                    }
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0 print-hide"
                  title="Close (Esc)"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Split Screen Workspace */}
            <div className={`flex flex-1 overflow-hidden min-h-0 ${resizingPanel ? 'select-none cursor-col-resize' : ''}`}>
              
              {/* Left Sidebar (Data Schema Selection) */}
              {!isPreview && (() => {
                const primaryTable = currentReport.config.dataSource.tables[0] || 'records';
                const activeRelationships = currentReport.config.dataSource.relationships || [];

                const ALL_LOCAL_TABLES = [
                  { value: 'records', label: 'records (Module items)' },
                  { value: 'service_desk_sessions', label: 'service_desk_sessions (Service Desk Interactions)' },
                  { value: 'service_desk_wrap_ups', label: 'service_desk_wrap_ups (Service Desk Wrap-Ups)' },
                  { value: 'tenant_members', label: 'tenant_members (Workforce)' },
                  { value: 'teams', label: 'teams (Tenant Teams)' },
                  { value: 'automations', label: 'automations (Workflows)' },
                  { value: 'catalog_items', label: 'catalog_items (Pricing Catalog)' },
                  ...modules
                    .filter((m: any) => m.type !== 'PAGE' && !m.isGlobal && !m.isIntakeTriage && !m.config?.isIntakeTriage)
                    .map((m: any) => ({ value: `module:${m.id}`, label: `${m.name} (Custom Module)` }))
                ];

                const availableTablesToJoin = ALL_LOCAL_TABLES.filter(t => t.value !== primaryTable && !activeRelationships.some(r => r.joinTable === t.value));
                const primaryKeyFields = getAvailableFields([primaryTable]);
                const joinKeyFields = newRelJoinTable ? getAvailableFields([newRelJoinTable]) : [];

                return (
                  <div
                    style={{ width: leftPanelWidth }}
                    className="border-r border-zinc-200 dark:border-zinc-800 p-4 bg-white dark:bg-zinc-900 flex flex-col gap-4 overflow-y-auto shrink-0"
                  >
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Dataset Origin</label>
                      <select
                        value={currentReport.config.dataSource.type}
                        onChange={(e) => {
                          const typeVal = e.target.value as 'local' | 'external' | 'saved_query';
                          const defaultTable = typeVal === 'external' ? ['leads'] : ['records'];
                          setCurrentReport(prev => {
                            if (!prev) return null;
                            return {
                              ...prev,
                              config: {
                                ...prev.config,
                                dataSource: { 
                                  type: typeVal, 
                                  tables: defaultTable, 
                                  relationships: [],
                                  queryId: typeVal === 'saved_query' ? savedQueries[0]?.id : undefined,
                                  querySql: typeVal === 'saved_query' ? savedQueries[0]?.sql : undefined
                                }
                              }
                            };
                          });
                          setSelectedWidgetId(null);
                          toast.success(`Data source changed to ${typeVal}`);
                        }}
                        className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                      >
                        <option value="local">Local Tenant Tables</option>
                        <option value="external">External Connector API</option>
                        <option value="saved_query">Saved SQL Query</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">
                        {currentReport.config.dataSource.type === 'saved_query' ? 'Select Published Query' : 'Source Database Table'}
                      </label>
                      {currentReport.config.dataSource.type === 'local' ? (
                        <select
                          value={currentReport.config.dataSource.tables[0] || 'records'}
                          onChange={(e) => {
                            setCurrentReport(prev => {
                              if (!prev) return null;
                              return {
                                ...prev,
                                config: {
                                  ...prev.config,
                                  dataSource: { ...prev.config.dataSource, tables: [e.target.value], relationships: [] }
                                }
                              };
                            });
                            setSelectedWidgetId(null);
                          }}
                          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                        >
                          <optgroup label="Standard System Tables">
                            <option value="records">records (Module items)</option>
                            <option value="service_desk_sessions">service_desk_sessions (Service Desk Interactions)</option>
                            <option value="service_desk_wrap_ups">service_desk_wrap_ups (Service Desk Wrap-Ups & Dispositions)</option>
                            <option value="tenant_members">tenant_members (Workforce)</option>
                            <option value="teams">teams (Tenant Teams)</option>
                            <option value="automations">automations (Workflows)</option>
                            <option value="catalog_items">catalog_items (Pricing Catalog)</option>
                          </optgroup>
                          <optgroup label="Database Modules">
                            {modules
                              .filter((m: any) => m.type !== 'PAGE' && !m.isGlobal && !m.isIntakeTriage && !m.config?.isIntakeTriage)
                              .map((m: any) => (
                                <option key={m.id} value={`module:${m.id}`}>
                                  {m.name} (Custom Module)
                                </option>
                              ))}
                          </optgroup>
                        </select>
                      ) : currentReport.config.dataSource.type === 'saved_query' ? (
                        <div className="space-y-2">
                          <select
                            value={currentReport.config.dataSource.queryId || ''}
                            onChange={(e) => {
                              const q = savedQueries.find(item => item.id === e.target.value);
                              setCurrentReport(prev => {
                                if (!prev) return null;
                                return {
                                  ...prev,
                                  config: {
                                    ...prev.config,
                                    dataSource: {
                                      ...prev.config.dataSource,
                                      queryId: e.target.value,
                                      querySql: q?.sql || prev.config.dataSource.querySql || '',
                                      tables: ['records']
                                    }
                                  }
                                };
                              });
                            }}
                            className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                          >
                            <option value="">Select a Saved Query...</option>
                            {savedQueries.map(q => (
                              <option key={q.id} value={q.id}>{q.name} ({q.folder || 'Default'})</option>
                            ))}
                          </select>
                          {currentReport.config.dataSource.querySql && (
                            <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-[10px] text-zinc-600 dark:text-zinc-400 break-all max-h-24 overflow-y-auto">
                              {currentReport.config.dataSource.querySql}
                            </div>
                          )}
                        </div>
                      ) : (
                        <select
                          value={currentReport.config.dataSource.connectorId || 'salesforce'}
                          onChange={(e) => {
                            setCurrentReport(prev => {
                              if (!prev) return null;
                              return {
                                ...prev,
                                config: {
                                  ...prev.config,
                                  dataSource: { ...prev.config.dataSource, connectorId: e.target.value, tables: ['leads'], relationships: [] }
                                }
                              };
                            });
                            setSelectedWidgetId(null);
                          }}
                          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                        >
                          <option value="salesforce">Salesforce Leads Pipeline</option>
                          <option value="postgres">PostgreSQL (MySQL Database)</option>
                          <option value="sheets">Google Sheets Sync</option>
                        </select>
                      )}
                    </div>

                    {/* Relational Joins & Data Modeling Panel */}
                    {currentReport.config.dataSource.type === 'local' && (
                      <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">Data Relationships</span>
                          {!isAddingRel && availableTablesToJoin.length > 0 && (
                            <button
                              onClick={() => {
                                const nextJoinTable = availableTablesToJoin[0]?.value || '';
                                setNewRelJoinTable(nextJoinTable);
                                const pFields = getAvailableFields([primaryTable]);
                                const jFields = nextJoinTable ? getAvailableFields([nextJoinTable]) : [];
                                setNewRelPrimaryKey(pFields[0]?.name || 'id');
                                setNewRelForeignKey(jFields[0]?.name || 'id');
                                setNewRelType('left');
                                setIsAddingRel(true);
                              }}
                              className="text-[10px] text-indigo-500 hover:text-indigo-400 font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus size={10} /> Add Join
                            </button>
                          )}
                        </div>

                        {/* Active Joins List */}
                        {activeRelationships.length > 0 && (
                          <div className="space-y-1.5">
                            {activeRelationships.map(rel => {
                              let tableLabel = rel.joinTable;
                              if (tableLabel.startsWith('module:')) {
                                const moduleId = tableLabel.split(':')[1];
                                const m = modules.find((mod: any) => mod.id === moduleId);
                                tableLabel = m ? m.name : moduleId;
                              } else {
                                tableLabel = tableLabel.replace('tenant_members', 'workforce');
                              }
                              return (
                                <div key={rel.id} className="p-2 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl text-[10px] flex justify-between items-center group/join">
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-1 font-semibold text-zinc-700 dark:text-zinc-300">
                                      <span className="capitalize text-zinc-500 dark:text-zinc-400 text-[10px] font-semibold">{rel.type} Join</span>
                                      <span>➔</span>
                                      <span className="text-indigo-500">{tableLabel}</span>
                                    </div>
                                    <div className="text-[9px] text-zinc-500 dark:text-zinc-400 font-mono">
                                      {rel.primaryKey} = {tableLabel.toLowerCase().replace(/\s+/g, '_')}.{rel.foreignKey}
                                    </div>
                                  </div>
                                  <button
                                    onClick={() => handleDeleteRelationship(rel.id)}
                                    className="text-zinc-400 hover:text-red-500 opacity-0 group-hover/join:opacity-100 transition-opacity p-1 cursor-pointer"
                                  >
                                    <Trash2 size={10} />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Add Join Form */}
                        {isAddingRel && (
                          <div className="p-3 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">Configure Join</span>
                            
                            <div className="space-y-1">
                              <label className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Target Table</label>
                              <select
                                value={newRelJoinTable}
                                onChange={(e) => {
                                  setNewRelJoinTable(e.target.value);
                                  const jFields = getAvailableFields([e.target.value]);
                                  setNewRelForeignKey(jFields[0]?.name || 'id');
                                }}
                                className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                              >
                                {availableTablesToJoin.map(t => (
                                  <option key={t.value} value={t.value}>{t.label}</option>
                                ))}
                              </select>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <label className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Primary Key</label>
                                <select
                                  value={newRelPrimaryKey}
                                  onChange={(e) => setNewRelPrimaryKey(e.target.value)}
                                  className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                                >
                                  {primaryKeyFields.map(f => (
                                    <option key={f.name} value={f.name}>{f.name}</option>
                                  ))}
                                </select>
                              </div>
                              <div className="space-y-1">
                                <label className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Foreign Key</label>
                                <select
                                  value={newRelForeignKey}
                                  onChange={(e) => setNewRelForeignKey(e.target.value)}
                                  className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                                >
                                  {joinKeyFields.map(f => (
                                    <option key={f.name} value={f.name}>{f.name}</option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Join Type</label>
                              <select
                                value={newRelType}
                                onChange={(e) => setNewRelType(e.target.value as 'left' | 'inner')}
                                className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                              >
                                <option value="left">Left Join (Keep all primary rows)</option>
                                <option value="inner">Inner Join (Only matching rows)</option>
                              </select>
                            </div>

                            <div className="flex gap-2 pt-1">
                              <button
                                onClick={() => {
                                  handleAddRelationship(newRelJoinTable, newRelPrimaryKey, newRelForeignKey, newRelType);
                                  setIsAddingRel(false);
                                }}
                                className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg py-1 text-[10px] font-semibold text-center cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setIsAddingRel(false)}
                                className="flex-1 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg py-1 text-[10px] font-semibold text-center cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Dashboard Slicers Config Panel */}
                    <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">Dashboard Slicers</span>
                        {!isAddingSlicer && availableFields.length > 0 && (
                          <button
                            onClick={() => {
                              setNewSlicerField(availableFields[0]?.name || '');
                              setIsAddingSlicer(true);
                            }}
                            className="text-[10px] text-indigo-500 hover:text-indigo-400 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus size={10} /> Add Slicer
                          </button>
                        )}
                      </div>

                      {/* Active Slicers List */}
                      {(currentReport.config.slicers || []).length > 0 && (
                        <div className="space-y-1.5">
                          {(currentReport.config.slicers || []).map(field => {
                            return (
                              <div key={field} className="p-2 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl text-[10px] flex justify-between items-center group/slicer">
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-zinc-700 dark:text-zinc-300">
                                    <span className="text-indigo-500 capitalize">{field.split('.').pop()}</span>
                                  </div>
                                  <div className="text-[9px] text-zinc-500 dark:text-zinc-400 font-mono">
                                    {field}
                                  </div>
                                </div>
                                <button
                                  onClick={() => handleDeleteSlicer(field)}
                                  className="text-zinc-400 hover:text-red-500 opacity-0 group-hover/slicer:opacity-100 transition-opacity p-1 cursor-pointer"
                                >
                                  <Trash2 size={10} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Add Slicer Form */}
                      {isAddingSlicer && (
                        <div className="p-3 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">Configure Slicer</span>
                          
                          <div className="space-y-1">
                            <label className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Filter Field</label>
                            <select
                              value={newSlicerField}
                              onChange={(e) => setNewSlicerField(e.target.value)}
                              className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                            >
                              {availableFields.map(f => (
                                <option key={f.name} value={f.name}>{f.name} ({f.type})</option>
                              ))}
                            </select>
                          </div>

                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => handleAddSlicer(newSlicerField)}
                              className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg py-1 text-[10px] font-semibold text-center cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              onClick={() => setIsAddingSlicer(false)}
                              className="flex-1 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg py-1 text-[10px] font-semibold text-center cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    {/* Calculated Fields / Formulas Panel */}
                    <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">Calculated Fields</span>
                        {!isAddingFormula && (
                          <button
                            onClick={() => {
                              setNewFormulaName('');
                              setNewFormulaBody('');
                              setIsAddingFormula(true);
                            }}
                            className="text-[10px] text-indigo-500 hover:text-indigo-400 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus size={10} /> Add Formula
                          </button>
                        )}
                      </div>

                      {/* Active Calculated Fields List */}
                      {(currentReport.config.calculatedFields || []).length > 0 && (
                        <div className="space-y-1.5">
                          {(currentReport.config.calculatedFields || []).map(cf => {
                            return (
                              <div key={cf.id} className="p-2 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl text-[10px] flex justify-between items-center group/cf">
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-zinc-700 dark:text-zinc-300">
                                    <span className="text-indigo-500 font-mono">{cf.name}</span>
                                  </div>
                                  <div className="text-[9px] text-zinc-500 dark:text-zinc-400 font-mono truncate max-w-[180px]" title={cf.formula}>
                                    {cf.formula}
                                  </div>
                                </div>
                                <button
                                  onClick={() => handleDeleteCalculatedField(cf.id)}
                                  className="text-zinc-400 hover:text-red-500 opacity-0 group-hover/cf:opacity-100 transition-opacity p-1 cursor-pointer"
                                >
                                  <Trash2 size={10} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Add Calculated Field Form */}
                      {isAddingFormula && (
                        <div className="p-3 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">Create Formula</span>
                          
                          <div className="space-y-1">
                            <label className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Field Name</label>
                            <input
                              type="text"
                              value={newFormulaName}
                              onChange={(e) => setNewFormulaName(e.target.value)}
                              placeholder="e.g. backlog_days"
                              className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:ring-2 focus:ring-indigo-500/20"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Formula Expression</label>
                            <textarea
                              value={newFormulaBody}
                              onChange={(e) => setNewFormulaBody(e.target.value)}
                              placeholder="e.g. TIMESPAN('days', {created_at}, TODAY())"
                              rows={3}
                              className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none font-mono focus:ring-2 focus:ring-indigo-500/20"
                            />
                          </div>

                          {/* Quick syntax reference guide */}
                          <div className="p-2 bg-indigo-500/5 border border-indigo-500/10 rounded-xl text-[9px] text-zinc-500 dark:text-zinc-400 space-y-1">
                            <span className="font-semibold text-indigo-500 block">Syntax Cheat Sheet:</span>
                            <div className="font-mono space-y-0.5">
                              <div>• {`{field}`} = Field reference</div>
                              <div>• IF(cond, t, e) = Ternary logic</div>
                              <div>• TIMESPAN('days', t1, t2) = Diff</div>
                              <div>• CONCAT(a, b, ...) = Concatenate</div>
                            </div>
                          </div>

                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => handleAddCalculatedField(newFormulaName, newFormulaBody)}
                              className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg py-1 text-[10px] font-semibold text-center cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              onClick={() => setIsAddingFormula(false)}
                              className="flex-1 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg py-1 text-[10px] font-semibold text-center cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">Available Schema Fields</span>
                      <div className="space-y-1.5">
                        {availableFields.map(f => (
                          <div key={f.name} className="flex items-center justify-between p-2 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl text-[11px] text-zinc-600 dark:text-zinc-300">
                            <span className="font-mono text-zinc-700 dark:text-zinc-300">{f.name}</span>
                            <span className="text-[10px] text-zinc-400 dark:text-zinc-500 uppercase font-semibold">{f.type}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Left Panel Resize Handle */}
              {!isPreview && (
                <div
                  onMouseDown={(e) => startPanelResize('left', e)}
                  title="Drag to resize Data Schema panel"
                  className={`w-1.5 -ml-0.5 shrink-0 cursor-col-resize z-20 transition-colors ${
                    resizingPanel === 'left'
                      ? 'bg-indigo-500/70'
                      : 'hover:bg-indigo-500/40'
                  }`}
                />
              )}

              {/* Center Canvas (Dashboard Rendering Layout) */}
              <div id="report-print-area" className="flex-1 p-6 overflow-y-auto bg-zinc-100/70 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px]">
                {/* Visual Widgets Toolbar */}
                {!isPreview && (
                  <div className="print-hide mb-6 p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xs flex flex-wrap gap-2 items-center">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mr-2">Visual toolbox:</span>
                    <button 
                      onClick={() => handleAddWidget('global_metric')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/30 rounded-lg text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 cursor-pointer transition-colors"
                    >
                      <TrendingUp size={12} /> Global Metric
                    </button>
                    <button 
                      onClick={() => handleAddWidget('kpi')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/5 hover:bg-indigo-500/10 border border-indigo-500/20 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer transition-colors"
                    >
                      <TrendingUp size={12} /> KPI Card
                    </button>
                    <button 
                      onClick={() => handleAddWidget('bar')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/5 hover:bg-indigo-500/10 border border-indigo-500/20 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer transition-colors"
                    >
                      <BarChart size={12} /> Bar Chart
                    </button>
                    <button 
                      onClick={() => handleAddWidget('line')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/5 hover:bg-indigo-500/10 border border-indigo-500/20 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer transition-colors"
                    >
                      <LineChart size={12} /> Line Chart
                    </button>
                    <button 
                      onClick={() => handleAddWidget('area')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/5 hover:bg-indigo-500/10 border border-indigo-500/20 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer transition-colors"
                    >
                      <Activity size={12} /> Area Chart
                    </button>
                    <button 
                      onClick={() => handleAddWidget('pie')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/5 hover:bg-indigo-500/10 border border-indigo-500/20 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer transition-colors"
                    >
                      <PieChart size={12} /> Pie Chart
                    </button>
                    <button 
                      onClick={() => handleAddWidget('table')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/5 hover:bg-indigo-500/10 border border-indigo-500/20 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer transition-colors"
                    >
                      <Table size={12} /> Data Table
                    </button>
                  </div>
                )}

                {/* Dashboard layout */}
                {currentReport.config.widgets.length === 0 ? (
                  <div className="h-64 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col justify-center items-center gap-2 text-center p-6 bg-white dark:bg-zinc-900">
                    <Layers size={32} className="text-zinc-400" />
                    <div>
                      <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Canvas is empty</h4>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Add visuals from the toolbox above to formulate your dashboard.</p>
                    </div>
                  </div>
                ) : (
                  <ReportBuilderCanvas
                    currentReport={currentReport}
                    isPreview={isPreview}
                    selectedWidgetId={selectedWidgetId}
                    setSelectedWidgetId={setSelectedWidgetId}
                    layout={layout}
                    handleLayoutChange={handleLayoutChange}
                    getAggregatedData={getAggregatedData}
                    handleDeleteWidget={handleDeleteWidget}
                    COLORS={brandChartColors}
                    handleChartElementClick={handleChartElementClick}
                    activeFilters={activeFilters}
                    handleSlicerChange={handleSlicerChange}
                    getUniqueValuesForField={getUniqueValuesForField}
                    handleClearFilters={() => setActiveFilters({})}
                    sourcesLoading={sourcesLoading}
                  />
                )}
              </div>

              {/* Right Panel Resize Handle */}
              {!isPreview && (
                <div
                  onMouseDown={(e) => startPanelResize('right', e)}
                  title="Drag to resize Visual Properties panel"
                  className={`w-1.5 -mr-0.5 shrink-0 cursor-col-resize z-20 transition-colors ${
                    resizingPanel === 'right'
                      ? 'bg-indigo-500/70'
                      : 'hover:bg-indigo-500/40'
                  }`}
                />
              )}

              {/* Right Sidebar (Widget Properties & Dimension Mapping) */}
              {!isPreview && (
                <div
                  style={{ width: rightPanelWidth }}
                  className="border-l border-zinc-200 dark:border-zinc-800 p-5 bg-white dark:bg-zinc-900 flex flex-col gap-4 overflow-y-auto shrink-0"
                >
                  {!selectedWidget ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-12 gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/60 flex items-center justify-center text-zinc-400 dark:text-zinc-500">
                        <Layers size={18} />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Visual Properties</h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Select a chart or widget on the canvas to configure its properties
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <h3 className="text-xs font-semibold text-zinc-900 dark:text-white uppercase tracking-wider">Visual Properties</h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Map local database fields to dimensions.</p>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Visual Title</label>
                        <input
                          type="text"
                          value={selectedWidget.title}
                          onChange={(e) => handleUpdateWidget(selectedWidget.id, { title: e.target.value })}
                          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:ring-1 focus:ring-indigo-500/30"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Layout Width</label>
                        <select
                          value={selectedWidget.w}
                          onChange={(e) => handleUpdateWidget(selectedWidget.id, { w: parseInt(e.target.value) })}
                          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                        >
                          <option value={4}>4 Columns (1/3 Width)</option>
                          <option value={6}>6 Columns (1/2 Width)</option>
                          <option value={8}>8 Columns (2/3 Width)</option>
                          <option value={12}>12 Columns (Full Width)</option>
                        </select>
                      </div>

                      {selectedWidget.type === 'global_metric' ? (
                        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4">
                          <GlobalMetricConfigPanel
                            config={selectedWidget.properties?.metricConfig || { kpiId: '', variant: 'compact' }}
                            onChange={(next) =>
                              handleUpdateWidget(selectedWidget.id, {
                                properties: { ...selectedWidget.properties, metricConfig: next }
                              })
                            }
                          />
                        </div>
                      ) : (() => {
                        const xLabel = selectedWidget.type === 'bar' || selectedWidget.type === 'line' || selectedWidget.type === 'area' ? 'Dimension (X-Axis)' :
                                       selectedWidget.type === 'pie' ? 'Slice Dimension (Category)' :
                                       selectedWidget.type === 'table' ? 'Row Grouping (Dimension)' :
                                       null;

                        const yLabel = selectedWidget.type === 'bar' || selectedWidget.type === 'line' || selectedWidget.type === 'area' ? 'Metric Value Field (Y-Axis)' :
                                       selectedWidget.type === 'pie' ? 'Slice Value Field' :
                                       selectedWidget.type === 'table' ? 'Column Value Field' :
                                       selectedWidget.type === 'kpi' ? 'Target Value Field' :
                                       'Metric Value Field';
                        
                        return (
                          <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-4">
                            {xLabel && (
                              <div className="space-y-2">
                                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">{xLabel}</label>
                                <select
                                  value={selectedWidget.properties.xAxisKey}
                                  onChange={(e) => handleUpdateWidget(selectedWidget.id, {
                                    properties: { ...selectedWidget.properties, xAxisKey: e.target.value }
                                  })}
                                  className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:ring-1 focus:ring-indigo-500/30"
                                >
                                  {availableFields.map(f => (
                                    <option key={f.name} value={f.name}>{f.name}</option>
                                  ))}
                                </select>
                              </div>
                            )}

                            <div className="space-y-2">
                              <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Aggregation Metric</label>
                              <select
                                value={selectedWidget.properties.aggregate}
                                onChange={(e) => handleUpdateWidget(selectedWidget.id, {
                                  properties: { ...selectedWidget.properties, aggregate: e.target.value as any }
                                })}
                                className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:ring-1 focus:ring-indigo-500/30"
                              >
                                <option value="count">Count (Number of items)</option>
                                <option value="sum">Sum (Add values)</option>
                                <option value="avg">Average value</option>
                                <option value="min">Minimum value</option>
                                <option value="max">Maximum value</option>
                              </select>
                            </div>

                            {yLabel && (
                              <div className="space-y-2">
                                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">{yLabel}</label>
                                {selectedWidget.properties.aggregate === 'count' ? (
                                  <div className="w-full bg-zinc-100/50 dark:bg-zinc-900/40 border border-zinc-200 dark:border-zinc-800/80 rounded-xl px-3 py-2 text-xs text-zinc-400 dark:text-zinc-500 cursor-not-allowed select-none">
                                    Record Count (Calculated)
                                  </div>
                                ) : (
                                  <select
                                    value={selectedWidget.properties.yAxisKey}
                                    onChange={(e) => handleUpdateWidget(selectedWidget.id, {
                                      properties: { ...selectedWidget.properties, yAxisKey: e.target.value }
                                    })}
                                    className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:ring-1 focus:ring-indigo-500/30"
                                  >
                                    {availableFields.filter(f => f.type === 'number').map(f => (
                                      <option key={f.name} value={f.name}>{f.name}</option>
                                    ))}
                                    {availableFields.filter(f => f.type !== 'number').map(f => (
                                      <option key={f.name} value={f.name}>{f.name} (Non-numeric)</option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            )}

                            <div className="space-y-2">
                              <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Chart Color</label>
                              <div className="flex gap-2">
                                {COLORS.map(color => (
                                  <button
                                    key={color}
                                    onClick={() => handleUpdateWidget(selectedWidget.id, {
                                      properties: { ...selectedWidget.properties, color }
                                    })}
                                    style={{ backgroundColor: color }}
                                    className={cn(
                                      "w-6 h-6 rounded-full border-2",
                                      selectedWidget.properties.color === color ? "border-zinc-950 dark:border-white scale-110" : "border-transparent"
                                    )}
                                  />
                                ))}
                              </div>
                            </div>

                            {/* Display toggles for chart types */}
                            {['bar', 'line', 'area', 'pie'].includes(selectedWidget.type) && (
                              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-3">
                                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Display Options</label>
                                <div className="space-y-2">
                                  {['bar', 'line', 'area'].includes(selectedWidget.type) && (
                                    <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={selectedWidget.properties.showGridlines ?? true}
                                        onChange={(e) => handleUpdateWidget(selectedWidget.id, {
                                          properties: { ...selectedWidget.properties, showGridlines: e.target.checked }
                                        })}
                                        className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5 bg-transparent"
                                      />
                                      <span>Show Gridlines</span>
                                    </label>
                                  )}
                                  <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={selectedWidget.properties.showLegend ?? false}
                                      onChange={(e) => handleUpdateWidget(selectedWidget.id, {
                                        properties: { ...selectedWidget.properties, showLegend: e.target.checked }
                                      })}
                                      className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5 bg-transparent"
                                    />
                                    <span>Show Legend</span>
                                  </label>
                                  <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={selectedWidget.properties.showTooltip ?? true}
                                      onChange={(e) => handleUpdateWidget(selectedWidget.id, {
                                        properties: { ...selectedWidget.properties, showTooltip: e.target.checked }
                                      })}
                                      className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5 bg-transparent"
                                    />
                                    <span>Show Hover Tooltips</span>
                                  </label>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
          </BuilderOverlayShell>
        )
      )}

      <StudioArtifactDetailsModal
        isOpen={
          Boolean(currentReport) &&
          (reportDetailsModalMode !== null || reportDetailsGuard.isGuardOpen)
        }
        mode={
          reportDetailsModalMode === 'create' && !reportDetailsGuard.isGuardOpen
            ? 'create'
            : 'edit'
        }
        artifactType="Report"
        icon={BarChart2}
        name={currentReport?.name || ''}
        description={currentReport?.description || ''}
        promptMessage={reportDetailsGuard.isGuardOpen ? reportDetailsGuard.guardPromptMessage : null}
        onConfirm={(vals) => {
          const wasGuard = reportDetailsGuard.isGuardOpen;
          setReportDetailsModalMode(null);
          setCurrentReport((prev) =>
            prev ? { ...prev, name: vals.name, description: vals.description } : prev
          );
          setIsReportDirty(true);
          if (wasGuard) {
            reportDetailsGuard.handleGuardConfirm(vals);
          }
        }}
        onCancel={() => {
          if (reportDetailsGuard.isGuardOpen) {
            reportDetailsGuard.handleGuardClose();
            return;
          }
          const wasCreate = reportDetailsModalMode === 'create';
          setReportDetailsModalMode(null);
          if (wasCreate) {
            setCurrentReport(null);
            setIsReportDirty(false);
            setIsBuilderFullscreen(false);
            navigate('?');
          }
        }}
      />

      <EmbedReportInPageModal
        isOpen={Boolean(embeddingReport)}
        onClose={() => setEmbeddingReport(null)}
        report={embeddingReport}
        onReportUpdated={(updatedReport) => {
          setReports(prev => prev.map(r => r.id === updatedReport.id ? updatedReport : r));
          if (currentReport?.id === updatedReport.id) {
            setCurrentReport(updatedReport);
          }
        }}
      />

      {showUnsavedConfirm && (
        <UnsavedChangesModal
          isOpen={showUnsavedConfirm}
          entityName="report"
          isSaving={savingReport}
          onSaveAndExit={async () => {
            await handleSaveReport();
            baselineReportSnapshotRef.current = serializedReportState;
      setIsReportDirty(false);
            setShowUnsavedConfirm(false);
            setIsBuilderFullscreen(false);
            navigate('?');
            fetchReports();
          }}
          onDiscardAndExit={() => {
            baselineReportSnapshotRef.current = serializedReportState;
      setIsReportDirty(false);
            setShowUnsavedConfirm(false);
            setIsBuilderFullscreen(false);
            navigate('?');
            fetchReports();
          }}
          onCancel={() => setShowUnsavedConfirm(false)}
        />
      )}
    </div>
  );
};
