import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import * as Icons from 'lucide-react';
import {
  Database,
  Cpu,
  ShieldCheck,
  Globe,
  Workflow,
  Search,
  ChevronDown,
  ChevronRight,
  Users,
  Plug,
  Zap,
  BarChart3,
  AlertCircle,
  ExternalLink,
  Play,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { toast } from 'sonner';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../UI/Primitives';
import { WorkQueue } from '../WorkQueue';
import { FormRenderer } from '../Builders/FormBuilder/FormRenderer';
import { GlobalMetricEmbed } from '../UI/GlobalMetricEmbed';
import { KpiRibbon } from '../UI/KpiRibbon';
import { QueueRenderer } from '../Builders/QueueBuilder/QueueRenderer';
import { SearchRenderer } from '../Search/SearchRenderer';
import { Table, Column } from '../UI/Table';
import { GlobalMetricEmbedConfig } from '../../types/kpi';
import { fetchModule, fetchRecords } from '../../services/dataService';
import { API_BASE_URL, DATA_API_URL } from '../../config';
import { cn, getFieldValue } from '../../lib/utils';
import { sanitizeHtml } from '../../lib/sanitizeHtml';
import { isUserAuthorizedForModule } from '../../utils/fieldSecurity';
import { builderCache } from '../../utils/builderCache';
import { PageGlobalFilterState } from './widgetCatalog';

export interface WorkspaceWidgetRendererProps {
  widget: any;
  tenant: any;
  session: any;
  activePage?: any;
  isBuilderCanvas?: boolean;
  globalFilters?: PageGlobalFilterState;
}

const getAuthToken = (session: any) =>
  (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token || '';

const getAuthHeaders = (tenant: any, session: any): Record<string, string> => {
  const token = getAuthToken(session);
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(tenant?.id ? { 'x-tenant-id': tenant.id } : {}),
  };
};

// --- SHARED GOOGLE-UI CARD SHELL ---
const WidgetShell: React.FC<{
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  noPadding?: boolean;
  className?: string;
}> = ({ title, subtitle, icon, badge, headerRight, children, noPadding = false, className }) => (
  <div
    className={cn(
      'h-full w-full flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden',
      className
    )}
  >
    {(title || headerRight || badge) && (
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <div className="w-7 h-7 rounded-lg bg-zinc-100/90 dark:bg-zinc-800/90 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate leading-tight">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {badge}
          {headerRight}
        </div>
      </div>
    )}
    <div className={cn('flex-1 min-h-0 flex flex-col overflow-hidden', !noPadding && 'p-4')}>
      {children}
    </div>
  </div>
);

const WidgetEmptyState: React.FC<{ icon: React.ReactNode; title: string; description?: string }> = ({
  icon,
  title,
  description,
}) => (
  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/30">
    <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 text-zinc-400 dark:text-zinc-500 flex items-center justify-center mb-2.5">
      {icon}
    </div>
    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{title}</p>
    {description && (
      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs leading-relaxed">
        {description}
      </p>
    )}
  </div>
);

// Safe arithmetic expression evaluator (no eval / no new Function)
function safeEvaluateNumericFormula(formula: string, row: Record<string, any>): number | string {
  try {
    const resolved = formula.replace(/\{([\w.:-]+)\}/g, (_, key) => {
      const val = row[key];
      const num = Number(val);
      return Number.isFinite(num) ? String(num) : '0';
    });
    // Only allow digits, decimal points, whitespace, and basic math operators
    if (!/^[\d\s+\-*/().]+$/.test(resolved)) {
      return row[formula] ?? '';
    }
    const tokens = resolved.match(/\d+(\.\d+)?|[+\-*/()]/g);
    if (!tokens || tokens.length === 0) return 0;

    let pos = 0;
    const parseExpr = (): number => {
      let left = parseTerm();
      while (tokens[pos] === '+' || tokens[pos] === '-') {
        const op = tokens[pos++];
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };
    const parseTerm = (): number => {
      let left = parseFactor();
      while (tokens[pos] === '*' || tokens[pos] === '/') {
        const op = tokens[pos++];
        const right = parseFactor();
        left = op === '*' ? left * right : right === 0 ? 0 : left / right;
      }
      return left;
    };
    const parseFactor = (): number => {
      if (tokens[pos] === '(') {
        pos++;
        const val = parseExpr();
        if (tokens[pos] === ')') pos++;
        return val;
      }
      if (tokens[pos] === '-') {
        pos++;
        return -parseFactor();
      }
      const n = parseFloat(tokens[pos++] || '0');
      return Number.isFinite(n) ? n : 0;
    };

    const result = parseExpr();
    if (!Number.isFinite(result)) return 0;
    return Number.isInteger(result) ? result : Number(result.toFixed(2));
  } catch {
    return 0;
  }
}

function matchesDateRange(dateVal: any, dateRange?: PageGlobalFilterState['dateRange']): boolean {
  if (!dateRange || dateRange === 'all' || !dateVal) return true;
  const ts = new Date(dateVal).getTime();
  if (Number.isNaN(ts)) return true;
  const days = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
  return Date.now() - ts <= days * 24 * 60 * 60 * 1000;
}

// --- 1. WORKSPACE SUMMARY (STATS GRID) ---
const StatsGridWidget: React.FC<{ tenant: any; session: any }> = ({ tenant, session }) => {
  const cacheKey = `stats_${tenant?.id || 'default'}`;
  const [stats, setStats] = useState<any>(() => builderCache.get(cacheKey) || null);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));

  useEffect(() => {
    if (!tenant?.id) {
      setLoading(false);
      return;
    }
    let mounted = true;
    fetch(`${API_BASE_URL}/api/data/stats`, { headers: getAuthHeaders(tenant, session) })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (mounted && json) {
          setStats(json);
          builderCache.set(cacheKey, json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [tenant?.id, session?.access_token, cacheKey]);

  const items = [
    {
      label: 'Active Records',
      value: stats?.activeRecords != null ? Number(stats.activeRecords).toLocaleString() : '0',
      icon: Database,
      tone: 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    },
    {
      label: 'Total Submissions',
      value: stats?.totalRecords != null ? Number(stats.totalRecords).toLocaleString() : '0',
      icon: Globe,
      tone: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Automations',
      value: stats?.aiAutomations != null ? Number(stats.aiAutomations).toLocaleString() : '0',
      icon: Cpu,
      tone: 'bg-violet-50 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400',
    },
    {
      label: 'Workspace Health',
      value: stats?.health || '100%',
      icon: ShieldCheck,
      tone: 'bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400',
    },
  ];

  return (
    <div className="h-full w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      {items.map((item) => {
        const IconComp = item.icon;
        return (
          <div
            key={item.label}
            className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl px-4 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
                {item.label}
              </span>
              <div className={cn('w-7 h-7 rounded-lg flex items-center justify-center shrink-0', item.tone)}>
                <IconComp size={15} />
              </div>
            </div>
            {loading && !stats ? (
              <div className="h-6 w-16 rounded-md bg-zinc-100 dark:bg-zinc-800 animate-pulse mt-2" />
            ) : (
              <p className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums mt-1.5">
                {item.value}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};

// --- 2. ACTIVE WORKFLOWS (LIVE DATA) ---
const ActiveWorkflowsWidget: React.FC<{ widget: any; tenant: any; session: any; isBuilderCanvas?: boolean }> = ({
  widget,
  tenant,
  session,
  isBuilderCanvas,
}) => {
  const navigate = useNavigate();
  const cacheKey = `workflows_widget_${tenant?.id || 'default'}`;
  const [workflows, setWorkflows] = useState<any[]>(() => builderCache.get(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));

  useEffect(() => {
    if (!tenant?.id) {
      setLoading(false);
      return;
    }
    let mounted = true;
    fetch(`${API_BASE_URL}/api/workflows`, { headers: getAuthHeaders(tenant, session) })
      .then((res): Promise<any> => (res.ok ? res.json() : Promise.resolve([])))
      .then((data) => {
        if (mounted) {
          const list = Array.isArray(data) ? data : data?.workflows || [];
          setWorkflows(list);
          builderCache.set(cacheKey, list);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [tenant?.id, session?.access_token, cacheKey]);

  const activeCount = workflows.filter((w) => w.isActive !== false && w.status !== 'Paused' && w.status !== 'Archived').length;

  return (
    <WidgetShell
      title={widget.title || 'Active Workflows'}
      icon={<Workflow size={15} />}
      badge={
        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          {activeCount} active
        </span>
      }
    >
      {loading && workflows.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-12 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 animate-pulse" />
          ))}
        </div>
      ) : workflows.length === 0 ? (
        <WidgetEmptyState
          icon={<Workflow size={18} />}
          title="No workflows configured"
          description="Create a workflow in Workflow Studio to monitor its status here."
        />
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-zinc-100 dark:divide-zinc-800/80 -mx-1 px-1">
          {workflows.slice(0, 12).map((wf: any) => {
            const isActive = wf.isActive !== false && wf.status !== 'Paused' && wf.status !== 'Draft';
            const stepCount = Array.isArray(wf.nodes)
              ? wf.nodes.length
              : Array.isArray(wf.config?.nodes)
              ? wf.config.nodes.length
              : null;
            return (
              <div
                key={wf.id}
                onClick={() => {
                  if (!isBuilderCanvas) navigate(`/workspace/settings/workflows`);
                }}
                className={cn(
                  'flex items-center justify-between gap-3 py-2.5 px-2 rounded-lg transition-colors',
                  !isBuilderCanvas && 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer'
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 shrink-0">
                    <Workflow size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {wf.name || 'Untitled Workflow'}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {wf.moduleName || (stepCount != null ? `${stepCount} stages` : 'Workspace workflow')}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    'text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0',
                    isActive
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                  )}
                >
                  {wf.status || (isActive ? 'Active' : 'Draft')}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </WidgetShell>
  );
};

// --- 3. ACCESSIBLE MODULES DIRECTORY ---
const AccessibleModulesWidget: React.FC<{ widget: any; isBuilderCanvas?: boolean }> = ({
  widget,
  isBuilderCanvas,
}) => {
  const navigate = useNavigate();
  const { modules, user, isDeveloper } = usePlatform();
  const { isSuperAdmin } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const displayStyle = widget.properties?.displayStyle || 'cards';
  const columns = Number(widget.properties?.columns) || 3;
  const showDescription = widget.properties?.showDescription !== false;
  const showCategory = widget.properties?.showCategory !== false;
  const showSearch = widget.properties?.showSearch !== false;
  const scope = widget.properties?.scope || 'all';
  const selectedModuleIds: string[] = widget.properties?.selectedModuleIds || [];
  const emptyMessage = widget.properties?.emptyMessage || 'No modules available for your role.';

  const accessibleModules = useMemo(() => {
    return (modules || []).filter((m: any) => {
      if (m.type === 'PAGE' || m.isGlobal || m.isIntakeTriage || m.config?.isIntakeTriage) return false;
      if (m.enabled === false) return false;
      if (scope === 'curated' && selectedModuleIds.length > 0 && !selectedModuleIds.includes(m.id)) {
        return false;
      }
      const isAdminOrDev =
        isDeveloper ||
        isSuperAdmin ||
        user?.role === 'SUPER_ADMIN' ||
        user?.role === 'TENANT_ADMIN' ||
        user?.role?.toLowerCase() === 'admin' ||
        user?.isSuperAdmin === true;
      if (!isAdminOrDev && !isUserAuthorizedForModule(user, m)) {
        return false;
      }
      return true;
    });
  }, [modules, scope, selectedModuleIds, isDeveloper, isSuperAdmin, user]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    accessibleModules.forEach((m: any) => {
      if (m.category) set.add(m.category);
    });
    return Array.from(set).sort();
  }, [accessibleModules]);

  const filteredModules = useMemo(() => {
    return accessibleModules.filter((m: any) => {
      if (selectedCategory !== 'all' && (m.category || 'General') !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.name?.toLowerCase().includes(q) ||
          m.description?.toLowerCase().includes(q) ||
          m.category?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [accessibleModules, selectedCategory, searchQuery]);

  const groupedModules = useMemo(() => {
    const groups: Record<string, any[]> = {};
    filteredModules.forEach((m: any) => {
      const cat = m.category || 'General';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(m);
    });
    return groups;
  }, [filteredModules]);

  const gridColClass =
    columns === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : columns === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const resolveIcon = (iconName: any) => {
    if (!iconName) return Icons.Box;
    return (Icons as any)[iconName] || Icons.Box;
  };

  const openModule = (modId: string) => {
    if (!isBuilderCanvas) navigate(`/workspace/modules/${modId}`);
  };

  return (
    <WidgetShell
      title={widget.title || 'Modules'}
      subtitle={widget.properties?.subtitle}
      icon={<Icons.Boxes size={15} />}
      badge={
        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
          {filteredModules.length}
        </span>
      }
    >
      {showSearch && (
        <div className="flex flex-wrap items-center gap-2 mb-3 shrink-0">
          <div className="relative flex-1 min-w-[160px]">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search modules..."
              className="w-full h-8 pl-8 pr-3 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/70 rounded-lg text-xs text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>
          {categories.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar">
              {['all', ...categories].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer',
                    selectedCategory === cat
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  )}
                >
                  {cat === 'all' ? 'All' : cat}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        {filteredModules.length === 0 ? (
          <WidgetEmptyState icon={<Icons.Boxes size={18} />} title={emptyMessage} />
        ) : displayStyle === 'tiles' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {filteredModules.map((mod: any) => {
              const IconComp = resolveIcon(mod.icon || mod.iconName);
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => openModule(mod.id)}
                  className="flex flex-col items-center justify-center p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/50 transition-all text-center group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-2">
                    <IconComp size={18} />
                  </div>
                  <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 line-clamp-1">
                    {mod.name}
                  </span>
                </button>
              );
            })}
          </div>
        ) : displayStyle === 'list' || displayStyle === 'compact-list' ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {filteredModules.map((mod: any) => {
              const IconComp = resolveIcon(mod.icon || mod.iconName);
              return (
                <div
                  key={mod.id}
                  onClick={() => openModule(mod.id)}
                  className="flex items-center justify-between gap-3 py-2.5 px-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 rounded-lg transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <IconComp size={14} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                        {mod.name}
                      </p>
                      {showDescription && displayStyle === 'list' && mod.description && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{mod.description}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {showCategory && mod.category && (
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                        {mod.category}
                      </span>
                    )}
                    <ChevronRight size={14} className="text-zinc-400 group-hover:text-indigo-500" />
                  </div>
                </div>
              );
            })}
          </div>
        ) : displayStyle === 'grouped' ? (
          <div className="space-y-4">
            {Object.entries(groupedModules).map(([cat, mods]) => (
              <div key={cat} className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">{cat}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                    {mods.length}
                  </span>
                </div>
                <div className={cn('grid gap-2.5', gridColClass)}>
                  {mods.map((mod: any) => {
                    const IconComp = resolveIcon(mod.icon || mod.iconName);
                    return (
                      <div
                        key={mod.id}
                        onClick={() => openModule(mod.id)}
                        className="p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-all cursor-pointer group"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                            <IconComp size={15} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                              {mod.name}
                            </p>
                            {showDescription && mod.description && (
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-0.5">
                                {mod.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={cn('grid gap-3', gridColClass)}>
            {filteredModules.map((mod: any) => {
              const IconComp = resolveIcon(mod.icon || mod.iconName);
              return (
                <div
                  key={mod.id}
                  onClick={() => openModule(mod.id)}
                  className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 transition-all cursor-pointer group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                        <IconComp size={15} />
                      </div>
                      {showCategory && mod.category && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                          {mod.category}
                        </span>
                      )}
                    </div>
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                      {mod.name}
                    </h4>
                    {showDescription && mod.description && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-1 leading-relaxed">
                        {mod.description}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </WidgetShell>
  );
};

// --- 4. MODULE RECORDS TABLE ---
const ModuleTableWidget: React.FC<{
  widget: any;
  tenant: any;
  session: any;
  isBuilderCanvas?: boolean;
  globalFilters?: PageGlobalFilterState;
}> = ({ widget, tenant, session, isBuilderCanvas, globalFilters }) => {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const { modules } = usePlatform();
  const moduleId = widget.properties?.moduleId;
  const pageSize = Number(widget.properties?.pageSize) || 8;
  const visibleColumnIds: string[] = Array.isArray(widget.properties?.visibleColumns)
    ? widget.properties.visibleColumns
    : [];

  const recordsCacheKey = `records_${tenant?.id || 'default'}_${moduleId || 'none'}`;
  const [records, setRecords] = useState<any[]>(() => builderCache.get(recordsCacheKey) || []);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const targetModule = useMemo(() => modules.find((m: any) => m.id === moduleId), [modules, moduleId]);

  const moduleFields = useMemo(() => {
    if (!targetModule) return [];
    return (
      targetModule.fields ||
      targetModule.config?.fields ||
      targetModule.config?.layout?.filter((f: any) => f?.id && !['heading', 'divider', 'spacer'].includes(f.type)) ||
      []
    );
  }, [targetModule]);

  useEffect(() => {
    if (!tenant?.id || !moduleId) return;
    let mounted = true;
    if (!builderCache.has(recordsCacheKey)) setLoading(true);
    const token = getAuthToken(session);
    fetchRecords(moduleId, tenant.id, token, 1, 50)
      .then((res) => {
        if (mounted) {
          const data = res.records || [];
          setRecords(data);
          builderCache.set(recordsCacheKey, data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [moduleId, tenant?.id, session?.access_token, recordsCacheKey]);

  const filteredRecords = useMemo(() => {
    return records.filter((rec: any) => {
      if (!matchesDateRange(rec.createdAt, globalFilters?.dateRange)) return false;
      if (globalFilters?.status && globalFilters.status !== 'all') {
        const st = String(rec.status || rec.data?.status || '').toLowerCase();
        if (st !== globalFilters.status.toLowerCase()) return false;
      }
      if (globalFilters?.search?.trim()) {
        const q = globalFilters.search.toLowerCase();
        const blob = JSON.stringify({ id: rec.id, title: rec.title, data: rec.data }).toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [records, globalFilters]);

  const columns: Column<any>[] = useMemo(() => {
    const baseCols: Column<any>[] = [
      {
        header: 'ID',
        accessor: (record: any) => (
          <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            #{String(record.id || '').slice(-6)}
          </span>
        ),
        sortable: true,
        sortKey: 'id',
        width: '80px',
      },
    ];

    const chosenFields =
      visibleColumnIds.length > 0
        ? moduleFields.filter((f: any) => visibleColumnIds.includes(f.id) || visibleColumnIds.includes(f.name))
        : [];

    if (chosenFields.length > 0) {
      chosenFields.slice(0, 4).forEach((f: any) => {
        const key = f.name || f.id;
        baseCols.push({
          header: f.label || key,
          accessor: (record: any) => {
            const val = getFieldValue(record.data || record, key);
            return (
              <span className="text-xs text-zinc-800 dark:text-zinc-200 line-clamp-1">
                {val !== undefined && val !== null && val !== '' ? String(val) : '—'}
              </span>
            );
          },
          sortable: true,
        });
      });
    } else {
      baseCols.push({
        header: 'Summary',
        accessor: (record: any) => {
          const dataObj = record.data || record;
          const firstField = moduleFields[0]?.name || moduleFields[0]?.id;
          let summaryVal = record.title || record.name || (firstField ? getFieldValue(dataObj, firstField) : null);
          if (!summaryVal && record.data) {
            const key = Object.keys(record.data).find((k) => !k.startsWith('_') && record.data[k]);
            if (key) summaryVal = record.data[key];
          }
          return (
            <span className="font-medium text-xs text-zinc-900 dark:text-zinc-100 line-clamp-1">
              {String(summaryVal || `Record ${String(record.id || '').slice(-6)}`)}
            </span>
          );
        },
        sortable: true,
      });
    }

    baseCols.push(
      {
        header: 'Created',
        accessor: (record: any) => (
          <span className="text-[11px] text-zinc-500 whitespace-nowrap tabular-nums">
            {record.createdAt ? new Date(record.createdAt).toLocaleDateString() : '—'}
          </span>
        ),
        sortable: true,
        sortKey: 'createdAt',
        width: '92px',
      },
      {
        header: '',
        align: 'right',
        filterable: false,
        accessor: (record: any) =>
          isBuilderCanvas ? (
            <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">Open</span>
          ) : (
            <Link
              to={
                pageId
                  ? `/workspace/pages/${pageId}/modules/${moduleId}/records/${record.id}`
                  : `/workspace/modules/${moduleId}/records/${record.id}`
              }
              onClick={(e) => e.stopPropagation()}
              className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Open
            </Link>
          ),
        width: '56px',
      }
    );

    return baseCols;
  }, [moduleId, pageId, moduleFields, visibleColumnIds, isBuilderCanvas]);

  if (!moduleId) {
    return (
      <WidgetShell title={widget.title || 'Records Table'} icon={<Icons.Table2 size={15} />}>
        <WidgetEmptyState
          icon={<Icons.Table2 size={18} />}
          title="No module selected"
          description="Select a Module in the properties panel to display its live records."
        />
      </WidgetShell>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <Table
        key={`module_table_widget_${moduleId}_${widget.id}`}
        filterScopeId={moduleId || widget.id}
        enableSavedViews={false}
        enableGrouping={false}
        enableChartToggle={false}
        enableSelection={false}
        enableSpreadsheetMode={false}
        scopeType="MODULE"
        scopeId={moduleId}
        tenantId={tenant?.id}
        token={getAuthToken(session)}
        data={filteredRecords}
        columns={columns}
        loading={loading && records.length === 0}
        title={widget.title || targetModule?.name || 'Records'}
        searchable={true}
        searchValue={search}
        onSearchChange={setSearch}
        enableFilters={false}
        onRowClick={(record) => {
          if (isBuilderCanvas) return;
          navigate(
            pageId
              ? `/workspace/pages/${pageId}/modules/${moduleId}/records/${record.id}`
              : `/workspace/modules/${moduleId}/records/${record.id}`
          );
        }}
        pageSize={pageSize}
        pageSizeOptions={[5, 8, 15, 25]}
        density="compact"
        className="h-full border-0 shadow-none rounded-none"
      />
    </div>
  );
};

// --- 5. MODULE SUBMISSION FORM ---
const ModuleCreatorWidget: React.FC<{
  widget: any;
  tenant: any;
  session: any;
  isBuilderCanvas?: boolean;
}> = ({ widget, tenant, session, isBuilderCanvas }) => {
  const { modules } = usePlatform();
  const [fields, setFields] = useState<any[]>([]);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const moduleId = widget.properties?.moduleId;
  const targetModule = useMemo(() => modules.find((m: any) => m.id === moduleId), [modules, moduleId]);

  useEffect(() => {
    if (!tenant?.id || !moduleId) {
      setFields([]);
      return;
    }
    let mounted = true;
    setLoading(true);
    fetchModule(moduleId, tenant.id, getAuthToken(session), modules)
      .then((mod) => {
        if (!mounted) return;
        const layout = mod?.config?.layout || [];
        const inputs = layout.filter(
          (item: any) => item && item.id && !['heading', 'divider', 'spacer'].includes(item.type)
        );
        const resolved = inputs.length > 0 ? inputs : mod?.fields || [];
        setFields(resolved);
        const defaults: Record<string, any> = {};
        resolved.forEach((f: any) => {
          if (f.type === 'checkbox') defaults[f.name || f.id] = false;
        });
        setFormData(defaults);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [moduleId, tenant?.id, session?.access_token, modules]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBuilderCanvas || !tenant?.id || !moduleId) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${DATA_API_URL}/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders(tenant, session) },
        body: JSON.stringify({ moduleId, ...formData }),
      });
      if (!res.ok) throw new Error('Failed to submit record');
      toast.success('Record created successfully.');
      const reset: Record<string, any> = {};
      fields.forEach((f: any) => {
        reset[f.name || f.id] = f.type === 'checkbox' ? false : '';
      });
      setFormData(reset);
    } catch (err: any) {
      toast.error(err.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WidgetShell
      title={widget.title || (targetModule ? `New ${targetModule.name}` : 'New Submission')}
      icon={<Icons.FilePlus2 size={15} />}
      badge={
        targetModule ? (
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
            {targetModule.name}
          </span>
        ) : undefined
      }
    >
      {!moduleId ? (
        <WidgetEmptyState
          icon={<Icons.FilePlus2 size={18} />}
          title="No module selected"
          description="Select a Module in the properties panel to render its submission form."
        />
      ) : loading && fields.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 animate-pulse" />
          ))}
        </div>
      ) : fields.length === 0 ? (
        <WidgetEmptyState icon={<Icons.FilePlus2 size={18} />} title="This module has no input fields" />
      ) : (
        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 overflow-y-auto space-y-3.5 pr-1 custom-scrollbar"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {fields.map((field: any) => {
              const key = field.name || field.id;
              const val = formData[key] ?? '';
              return (
                <div key={field.id || key} className={cn('space-y-1', field.colSpan === 12 ? 'md:col-span-2' : '')}>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    {field.label || key}
                    {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                  </label>
                  {field.type === 'checkbox' ? (
                    <label className="flex items-center gap-2 py-1 text-xs text-zinc-600 dark:text-zinc-400">
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => setFormData((prev) => ({ ...prev, [key]: e.target.checked }))}
                        className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600"
                      />
                      <span>Enabled</span>
                    </label>
                  ) : field.type === 'select' ? (
                    <select
                      required={field.required}
                      value={val}
                      onChange={(e) => setFormData((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="w-full h-8.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                    >
                      <option value="">Select an option...</option>
                      {(field.options || []).map((o: any) => {
                        const optVal = typeof o === 'string' ? o : o.value || o.label;
                        const optLbl = typeof o === 'string' ? o : o.label || o.value;
                        return (
                          <option key={optVal} value={optVal}>
                            {optLbl}
                          </option>
                        );
                      })}
                    </select>
                  ) : field.type === 'longText' || field.type === 'textarea' ? (
                    <textarea
                      required={field.required}
                      placeholder={field.placeholder || `Enter ${field.label || key}...`}
                      value={val}
                      onChange={(e) => setFormData((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 resize-none h-20"
                    />
                  ) : (
                    <input
                      type={
                        field.type === 'date'
                          ? 'date'
                          : field.type === 'number' || field.type === 'currency'
                          ? 'number'
                          : field.type === 'email'
                          ? 'email'
                          : 'text'
                      }
                      required={field.required}
                      placeholder={field.placeholder || `Enter ${field.label || key}...`}
                      value={val}
                      onChange={(e) => setFormData((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="w-full h-8.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
            <Button type="submit" loading={submitting} size="sm">
              Submit
            </Button>
          </div>
        </form>
      )}
    </WidgetShell>
  );
};

// --- 6. CHART WIDGET (LIGHT/DARK AWARE + GROUP-BY) ---
const ChartWidget: React.FC<{
  widget: any;
  tenant: any;
  session: any;
  globalFilters?: PageGlobalFilterState;
}> = ({ widget, tenant, session, globalFilters }) => {
  const { modules } = usePlatform();
  const moduleId = widget.properties?.moduleId;
  const chartType = widget.properties?.chartType || 'bar';
  const groupBy = widget.properties?.groupBy || 'createdAt';
  const targetModule = useMemo(() => modules.find((m: any) => m.id === moduleId), [modules, moduleId]);

  const cacheKey = `chart_raw_${tenant?.id || 'default'}_${moduleId || 'none'}`;
  const [records, setRecords] = useState<any[]>(() => builderCache.get(cacheKey) || []);
  const [loading, setLoading] = useState(() => Boolean(moduleId) && !builderCache.has(cacheKey));

  useEffect(() => {
    if (!tenant?.id || !moduleId) {
      setLoading(false);
      return;
    }
    let mounted = true;
    if (!builderCache.has(cacheKey)) setLoading(true);
    fetchRecords(moduleId, tenant.id, getAuthToken(session), 1, 100)
      .then((res) => {
        if (mounted) {
          const recs = res.records || [];
          setRecords(recs);
          builderCache.set(cacheKey, recs);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [moduleId, tenant?.id, session?.access_token, cacheKey]);

  const chartData = useMemo(() => {
    const filtered = records.filter((r: any) => {
      if (!matchesDateRange(r.createdAt, globalFilters?.dateRange)) return false;
      if (globalFilters?.status && globalFilters.status !== 'all') {
        const st = String(r.status || r.data?.status || '').toLowerCase();
        if (st !== globalFilters.status.toLowerCase()) return false;
      }
      if (globalFilters?.search?.trim()) {
        const q = globalFilters.search.toLowerCase();
        if (!JSON.stringify(r).toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const grouped: Record<string, number> = {};
    filtered.forEach((r: any) => {
      let label: string;
      if (groupBy === 'createdAt') {
        label = new Date(r.createdAt || Date.now()).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        });
      } else if (groupBy === 'status') {
        label = String(r.status || r.data?.status || 'Unspecified');
      } else {
        const rawVal = getFieldValue(r.data || r, groupBy);
        label = rawVal !== undefined && rawVal !== null && rawVal !== '' ? String(rawVal) : 'Unspecified';
      }
      grouped[label] = (grouped[label] || 0) + 1;
    });

    const entries = Object.entries(grouped).map(([label, count]) => ({ label, count }));
    return groupBy === 'createdAt' ? entries.reverse() : entries.sort((a, b) => b.count - a.count).slice(0, 12);
  }, [records, groupBy, globalFilters]);

  return (
    <WidgetShell
      title={widget.title || 'Record Trends'}
      subtitle={targetModule ? targetModule.name : undefined}
      icon={<Icons.BarChart size={15} />}
    >
      {!moduleId ? (
        <WidgetEmptyState
          icon={<Icons.BarChart size={18} />}
          title="No module selected"
          description="Select a Module in the properties panel to chart its records."
        />
      ) : loading && chartData.length === 0 ? (
        <div className="flex-1 rounded-lg bg-zinc-100/70 dark:bg-zinc-800/50 animate-pulse" />
      ) : chartData.length === 0 ? (
        <WidgetEmptyState icon={<Icons.BarChart size={18} />} title="No matching records to chart" />
      ) : (
        <div className="flex-1 w-full min-h-[150px] min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={140}>
            {chartType === 'line' ? (
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-zinc-200 dark:text-zinc-800" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid rgba(113,113,122,0.2)',
                    fontSize: '12px',
                  }}
                />
                <Line type="monotone" dataKey="count" stroke="#4f46e5" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              </LineChart>
            ) : chartType === 'area' ? (
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-zinc-200 dark:text-zinc-800" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid rgba(113,113,122,0.2)',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="count" stroke="#4f46e5" fill="#4f46e5" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            ) : (
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-zinc-200 dark:text-zinc-800" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid rgba(113,113,122,0.2)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </WidgetShell>
  );
};

// --- 7. REPORT WIDGET EMBED (SAFE FORMULA, SCOPED QUERIES, ZERO MOCKS) ---
const CHART_COLORS = ['#4f46e5', '#0d9488', '#2563eb', '#d97706', '#7c3aed', '#db2777', '#059669'];

export const ReportWidgetEmbed: React.FC<{ widget: any; tenant: any; session: any }> = ({
  widget,
  tenant,
  session,
}) => {
  const { members, teams } = usePlatform();
  const reportId = widget.properties?.reportId;
  const reportCacheKey = `report_${tenant?.id || 'default'}_${reportId || 'none'}`;
  const [report, setReport] = useState<any>(() => builderCache.get(reportCacheKey) || null);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(() => Boolean(reportId) && !builderCache.has(reportCacheKey));
  const [activeFilters, setActiveFilters] = useState<Record<string, any>>({});

  useEffect(() => {
    if (!tenant?.id || !reportId) {
      setLoading(false);
      return;
    }
    let mounted = true;
    const headers = getAuthHeaders(tenant, session);
    if (!builderCache.has(reportCacheKey)) setLoading(true);

    fetch(`${API_BASE_URL}/api/reports/${reportId}`, { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (rep) => {
        if (!mounted || !rep) return;
        setReport(rep);
        builderCache.set(reportCacheKey, rep);

        // Fetch only records for modules referenced by this report (no unbounded tenant dump)
        const tables: string[] = [
          ...(rep.config?.dataSource?.tables || []),
          ...((rep.config?.dataSource?.relationships || []).map((rel: any) => rel.joinTable)),
        ];
        const moduleIds = Array.from(
          new Set(tables.filter((t) => typeof t === 'string' && t.startsWith('module:')).map((t) => t.split(':')[1]))
        );

        if (moduleIds.length > 0) {
          const token = getAuthToken(session);
          const results = await Promise.all(
            moduleIds.map((mId) =>
              fetchRecords(mId, tenant.id, token, 1, 200)
                .then((r): any[] => r.records || [])
                .catch((): any[] => [])
            )
          );
          if (mounted) setRecords(results.flat());
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [reportId, tenant?.id, session?.access_token, reportCacheKey]);

  const rawDataset = useMemo(() => {
    const tables: string[] = report?.config?.dataSource?.tables || [];
    if (tables.length === 0) return [];
    const primary = tables[0];
    let rows: any[] = [];
    if (primary.startsWith('module:')) {
      const mId = primary.split(':')[1];
      rows = records
        .filter((r) => r.moduleId === mId)
        .map((r) => ({ id: r.id, status: r.status, created_at: r.createdAt, ...(r.data || {}) }));
    } else if (primary === 'tenant_members') {
      rows = members || [];
    } else if (primary === 'teams') {
      rows = teams || [];
    } else if (primary === 'records') {
      rows = records;
    }

    const calculatedFields = report?.config?.calculatedFields || [];
    if (calculatedFields.length > 0) {
      rows = rows.map((row) => {
        const next = { ...row };
        calculatedFields.forEach((cf: any) => {
          next[cf.name] = safeEvaluateNumericFormula(cf.formula || '', row);
        });
        return next;
      });
    }
    return rows;
  }, [report, records, members, teams]);

  const getAggregated = (w: any) => {
    const filtered = rawDataset.filter((row) =>
      Object.entries(activeFilters).every(([k, v]) => !v || String(row[k]) === String(v))
    );
    const xKey = w.properties?.xAxisKey || 'id';
    const yKey = w.properties?.yAxisKey;
    const agg = w.properties?.aggregate || 'count';

    const groups: Record<string, any[]> = {};
    filtered.forEach((item) => {
      const k = item[xKey] != null && item[xKey] !== '' ? String(item[xKey]) : 'Unspecified';
      if (!groups[k]) groups[k] = [];
      groups[k].push(item);
    });

    return Object.entries(groups).map(([name, items]) => {
      if (agg === 'count') return { name, value: items.length };
      const nums = items.map((i) => parseFloat(i[yKey])).filter((n) => !Number.isNaN(n));
      if (nums.length === 0) return { name, value: 0 };
      if (agg === 'sum') return { name, value: nums.reduce((a, b) => a + b, 0) };
      if (agg === 'avg') return { name, value: Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2)) };
      if (agg === 'min') return { name, value: Math.min(...nums) };
      return { name, value: Math.max(...nums) };
    });
  };

  if (!reportId) {
    return (
      <WidgetShell title={widget.title || 'Report'} icon={<BarChart3 size={15} />}>
        <WidgetEmptyState
          icon={<BarChart3 size={18} />}
          title="No report selected"
          description="Select a published report in the properties panel to display its charts."
        />
      </WidgetShell>
    );
  }

  if (loading && !report) {
    return (
      <WidgetShell title={widget.title || 'Report'} icon={<BarChart3 size={15} />}>
        <div className="flex-1 rounded-lg bg-zinc-100/70 dark:bg-zinc-800/50 animate-pulse" />
      </WidgetShell>
    );
  }

  if (!report) {
    return (
      <WidgetShell title={widget.title || 'Report'} icon={<BarChart3 size={15} />}>
        <WidgetEmptyState
          icon={<AlertCircle size={18} />}
          title="Report unavailable"
          description="This report could not be found or may have been deleted."
        />
      </WidgetShell>
    );
  }

  const visuals = report.config?.widgets || [];
  const slicers: string[] = report.config?.slicers || [];

  return (
    <WidgetShell
      title={report.name || widget.title || 'Report'}
      subtitle={report.description}
      icon={<BarChart3 size={15} />}
    >
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-4">
        {slicers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800">
            <span className="text-[11px] font-medium text-zinc-500">Filters:</span>
            {slicers.map((field) => {
              const vals = Array.from(new Set(rawDataset.map((r) => r[field]).filter(Boolean)));
              return (
                <select
                  key={field}
                  value={activeFilters[field] || ''}
                  onChange={(e) => setActiveFilters((prev) => ({ ...prev, [field]: e.target.value }))}
                  className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md px-2 text-xs text-zinc-700 dark:text-zinc-200 outline-none"
                >
                  <option value="">All {field.split('.').pop()?.replace(/_/g, ' ')}</option>
                  {vals.map((v) => (
                    <option key={String(v)} value={String(v)}>
                      {String(v)}
                    </option>
                  ))}
                </select>
              );
            })}
            {Object.values(activeFilters).some(Boolean) && (
              <button
                type="button"
                onClick={() => setActiveFilters({})}
                className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {visuals.length === 0 ? (
          <WidgetEmptyState icon={<BarChart3 size={18} />} title="This report has no configured visuals" />
        ) : (
          <div className="grid grid-cols-12 gap-4">
            {visuals.map((v: any) => {
              const span =
                v.w === 4
                  ? 'col-span-12 md:col-span-4'
                  : v.w === 6
                  ? 'col-span-12 md:col-span-6'
                  : v.w === 8
                  ? 'col-span-12 md:col-span-8'
                  : 'col-span-12';
              const aggData = getAggregated(v);
              return (
                <div
                  key={v.id}
                  className={cn(
                    'p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800 h-72 flex flex-col bg-white dark:bg-zinc-900',
                    span
                  )}
                >
                  <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-3 shrink-0">{v.title}</p>
                  <div className="flex-1 min-h-0 w-full flex items-center justify-center">
                    {v.type === 'global_metric' ? (
                      <GlobalMetricEmbed config={v.properties?.metricConfig || { kpiId: '', variant: 'compact' }} />
                    ) : aggData.length === 0 ? (
                      <span className="text-xs text-zinc-400">No data rows found</span>
                    ) : v.type === 'kpi' ? (
                      <div className="text-center">
                        <p className="text-3xl font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
                          {aggData.reduce((acc, d) => acc + d.value, 0).toLocaleString()}
                        </p>
                      </div>
                    ) : v.type === 'table' ? (
                      <div className="w-full h-full overflow-y-auto text-xs">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                              <th className="py-1.5 font-medium">Category</th>
                              <th className="py-1.5 text-right font-medium">Value</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                            {aggData.map((d) => (
                              <tr key={d.name}>
                                <td className="py-1.5 text-zinc-800 dark:text-zinc-200">{d.name}</td>
                                <td className="py-1.5 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                                  {d.value.toLocaleString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={140}>
                        {v.type === 'line' ? (
                          <LineChart data={aggData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-zinc-200 dark:text-zinc-800" />
                            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#71717a' }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fontSize: 10, fill: '#71717a' }} axisLine={false} tickLine={false} />
                            <Tooltip />
                            {v.properties?.showLegend && <Legend wrapperStyle={{ fontSize: '10px' }} />}
                            <Line type="monotone" dataKey="value" stroke={v.properties?.color || '#4f46e5'} strokeWidth={2} />
                          </LineChart>
                        ) : v.type === 'area' ? (
                          <AreaChart data={aggData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-zinc-200 dark:text-zinc-800" />
                            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#71717a' }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fontSize: 10, fill: '#71717a' }} axisLine={false} tickLine={false} />
                            <Tooltip />
                            <Area type="monotone" dataKey="value" stroke={v.properties?.color || '#4f46e5'} fill={v.properties?.color || '#4f46e5'} fillOpacity={0.14} />
                          </AreaChart>
                        ) : v.type === 'pie' ? (
                          <PieChart>
                            <Pie data={aggData} cx="50%" cy="50%" innerRadius={42} outerRadius={64} paddingAngle={2} dataKey="value">
                              {aggData.map((_, idx) => (
                                <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        ) : (
                          <BarChart data={aggData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-zinc-200 dark:text-zinc-800" />
                            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#71717a' }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fontSize: 10, fill: '#71717a' }} axisLine={false} tickLine={false} />
                            <Tooltip />
                            <Bar dataKey="value" fill={v.properties?.color || '#4f46e5'} radius={[4, 4, 0, 0]} />
                          </BarChart>
                        )}
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </WidgetShell>
  );
};

// --- 8. HERO / WELCOME BANNER ---
const HeroBannerWidget: React.FC<{ widget: any; isBuilderCanvas?: boolean }> = ({ widget, isBuilderCanvas }) => {
  const navigate = useNavigate();
  const tone = widget.properties?.tone || 'indigo';
  const toneClasses: Record<string, string> = {
    indigo: 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-transparent',
    emerald: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-transparent',
    slate: 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border-zinc-200/80 dark:border-zinc-800',
  };
  const isLightSurface = tone === 'slate';
  const btnLabel = widget.properties?.buttonLabel;
  const btnTarget = widget.properties?.buttonTarget;

  return (
    <div
      className={cn(
        'h-full w-full rounded-xl border px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden',
        toneClasses[tone] || toneClasses.indigo
      )}
    >
      <div className="min-w-0 space-y-1">
        <h2 className="text-lg font-semibold tracking-tight truncate">
          {widget.title || 'Welcome to your workspace'}
        </h2>
        {widget.properties?.subtitle && (
          <p
            className={cn(
              'text-xs leading-relaxed max-w-2xl line-clamp-2',
              isLightSurface ? 'text-zinc-500 dark:text-zinc-400' : 'text-white/85'
            )}
          >
            {widget.properties.subtitle}
          </p>
        )}
      </div>
      {btnLabel && (
        <button
          type="button"
          onClick={() => {
            if (isBuilderCanvas || !btnTarget) return;
            if (/^https?:\/\//i.test(btnTarget)) {
              window.open(btnTarget, '_blank', 'noopener,noreferrer');
            } else {
              navigate(btnTarget);
            }
          }}
          className={cn(
            'h-8.5 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer',
            isLightSurface
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
              : 'bg-white text-indigo-700 hover:bg-indigo-50'
          )}
        >
          <span>{btnLabel}</span>
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  );
};

// --- 9. FAQ ACCORDION ---
const FaqWidget: React.FC<{ widget: any }> = ({ widget }) => {
  const items: { id: string; question: string; answer: string }[] = Array.isArray(widget.properties?.items)
    ? widget.properties.items
    : [];
  const [openId, setOpenId] = useState<string | null>(items[0]?.id || null);

  return (
    <WidgetShell title={widget.title || 'Frequently Asked Questions'} icon={<Icons.HelpCircle size={15} />}>
      {items.length === 0 ? (
        <WidgetEmptyState
          icon={<Icons.HelpCircle size={18} />}
          title="No questions added yet"
          description="Add questions and answers in the properties panel."
        />
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {items.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id} className="py-2.5 first:pt-0">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="w-full flex items-center justify-between gap-2 text-left text-xs font-medium text-zinc-900 dark:text-zinc-100 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    size={14}
                    className={cn('text-zinc-400 transition-transform shrink-0', isOpen && 'rotate-180')}
                  />
                </button>
                {isOpen && (
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
                    {item.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </WidgetShell>
  );
};

// --- 10. QUICK ACTIONS / BUTTON BAR ---
const QuickActionsWidget: React.FC<{
  widget: any;
  tenant: any;
  session: any;
  isBuilderCanvas?: boolean;
}> = ({ widget, tenant, session, isBuilderCanvas }) => {
  const navigate = useNavigate();
  const [runningId, setRunningId] = useState<string | null>(null);
  const actions: any[] = Array.isArray(widget.properties?.actions) ? widget.properties.actions : [];

  const handleAction = async (act: any) => {
    if (isBuilderCanvas) return;
    if (act.actionType === 'automation' && act.target) {
      setRunningId(act.id);
      try {
        const res = await fetch(`${API_BASE_URL}/api/automations/${act.target}/trigger`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders(tenant, session) },
          body: JSON.stringify({ source: 'workspace_page_quick_action' }),
        });
        if (!res.ok) throw new Error('Could not trigger automation');
        toast.success(`Triggered "${act.label}"`);
      } catch (err: any) {
        toast.error(err.message || 'Failed to trigger automation');
      } finally {
        setRunningId(null);
      }
      return;
    }
    if (act.actionType === 'url' && act.target) {
      window.open(act.target, '_blank', 'noopener,noreferrer');
      return;
    }
    if (act.actionType === 'module' && act.target) {
      navigate(`/workspace/modules/${act.target}`);
      return;
    }
    if (act.target) {
      navigate(act.target);
    }
  };

  return (
    <WidgetShell title={widget.title || 'Quick Actions'} icon={<Zap size={15} />}>
      {actions.length === 0 ? (
        <WidgetEmptyState
          icon={<Zap size={18} />}
          title="No actions configured"
          description="Add buttons in the properties panel to open modules, pages, or trigger automations."
        />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {actions.map((act) => {
            const IconComp = (Icons as any)[act.icon] || (act.actionType === 'automation' ? Play : ExternalLink);
            const isPrimary = act.tone === 'primary';
            return (
              <button
                key={act.id}
                type="button"
                disabled={runningId === act.id}
                onClick={() => handleAction(act)}
                className={cn(
                  'h-8.5 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                  isPrimary
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs'
                    : 'bg-zinc-50 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200'
                )}
              >
                <IconComp size={13} />
                <span>{runningId === act.id ? 'Running...' : act.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </WidgetShell>
  );
};

// --- 11. TABBED SECTION CONTAINER ---
const TabsContainerWidget: React.FC<{ widget: any }> = ({ widget }) => {
  const tabs: { id: string; label: string; content: string }[] = Array.isArray(widget.properties?.tabs)
    ? widget.properties.tabs
    : [];
  const [activeTabId, setActiveTabId] = useState<string>(tabs[0]?.id || '');

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeTabId)) {
      setActiveTabId(tabs[0].id);
    }
  }, [tabs, activeTabId]);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  return (
    <WidgetShell title={widget.title || 'Workspace Guide'} icon={<Icons.FolderKanban size={15} />} noPadding>
      {tabs.length === 0 ? (
        <div className="p-4 flex-1 flex">
          <WidgetEmptyState icon={<Icons.FolderKanban size={18} />} title="No tabs configured" />
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          <div className="flex items-center gap-1 px-4 pt-2 border-b border-zinc-100 dark:border-zinc-800/80 overflow-x-auto shrink-0">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTabId(tab.id)}
                className={cn(
                  'px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer -mb-px',
                  activeTab?.id === tab.id
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div
            className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 prose dark:prose-invert max-w-none text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed"
            dangerouslySetInnerHTML={{
              __html: sanitizeHtml(activeTab?.content || '<p>No content in this tab.</p>'),
            }}
          />
        </div>
      )}
    </WidgetShell>
  );
};

// --- 12. PEOPLE & TEAMS DIRECTORY ---
const PeopleDirectoryWidget: React.FC<{ widget: any }> = ({ widget }) => {
  const { members, teams } = usePlatform();
  const [search, setSearch] = useState('');
  const mode = widget.properties?.mode || 'members';
  const showSearch = widget.properties?.showSearch !== false;

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (mode === 'teams') {
      return (teams || []).filter((t: any) => !q || t.name?.toLowerCase().includes(q));
    }
    return (members || []).filter((m: any) => {
      if (!q) return true;
      const name = `${m.firstName || ''} ${m.lastName || ''} ${m.name || ''}`.toLowerCase();
      return name.includes(q) || m.email?.toLowerCase().includes(q) || m.role?.toLowerCase().includes(q);
    });
  }, [members, teams, mode, search]);

  return (
    <WidgetShell
      title={widget.title || 'People & Teams'}
      icon={<Users size={15} />}
      badge={
        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
          {list.length}
        </span>
      }
    >
      {showSearch && (
        <div className="relative mb-3 shrink-0">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={mode === 'teams' ? 'Search teams...' : 'Search people...'}
            className="w-full h-8 pl-8 pr-3 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/70 rounded-lg text-xs text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500"
          />
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-zinc-100 dark:divide-zinc-800/80">
        {list.length === 0 ? (
          <WidgetEmptyState icon={<Users size={18} />} title="No matching results" />
        ) : (
          list.slice(0, 20).map((item: any) => {
            const displayName =
              item.name || `${item.firstName || ''} ${item.lastName || ''}`.trim() || item.email || 'Member';
            const initials = displayName.slice(0, 2).toUpperCase();
            return (
              <div key={item.id} className="flex items-center justify-between gap-2.5 py-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[11px] font-semibold flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">{displayName}</p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {mode === 'teams' ? item.description || 'Team' : item.email || item.jobTitle || ''}
                    </p>
                  </div>
                </div>
                {item.role && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 shrink-0">
                    {item.role}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </WidgetShell>
  );
};

// --- 13. SAVED QUERY / CONNECTOR DATA WIDGET ---
const ConnectorDataWidget: React.FC<{ widget: any; tenant: any; session: any }> = ({
  widget,
  tenant,
  session,
}) => {
  const savedQueryId = widget.properties?.savedQueryId;
  const maxRows = Number(widget.properties?.maxRows) || 10;
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant?.id || !savedQueryId) return;
    let mounted = true;
    setLoading(true);
    setError(null);
    fetch(`${API_BASE_URL}/api/saved-queries/${savedQueryId}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders(tenant, session) },
      body: JSON.stringify({ limit: maxRows }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to run query');
        return res.json();
      })
      .then((data) => {
        if (mounted) {
          const list = Array.isArray(data) ? data : data?.rows || data?.results || [];
          setRows(list.slice(0, maxRows));
        }
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Query execution failed');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [savedQueryId, maxRows, tenant?.id, session?.access_token]);

  const columns = rows.length > 0 ? Object.keys(rows[0]).slice(0, 5) : [];

  return (
    <WidgetShell title={widget.title || 'Live Data Feed'} icon={<Plug size={15} />}>
      {!savedQueryId ? (
        <WidgetEmptyState
          icon={<Plug size={18} />}
          title="No data query connected"
          description="Select a Saved Query in the properties panel to display live results."
        />
      ) : loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-8 rounded-md bg-zinc-100 dark:bg-zinc-800/60 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <WidgetEmptyState icon={<AlertCircle size={18} />} title={error} />
      ) : rows.length === 0 ? (
        <WidgetEmptyState icon={<Plug size={18} />} title="Query returned no rows" />
      ) : (
        <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
                {columns.map((col) => (
                  <th key={col} className="py-2 pr-3 font-medium whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {rows.map((row, idx) => (
                <tr key={idx}>
                  {columns.map((col) => (
                    <td key={col} className="py-2 pr-3 text-zinc-800 dark:text-zinc-200 truncate max-w-[180px]">
                      {row[col] !== null && row[col] !== undefined ? String(row[col]) : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WidgetShell>
  );
};

// --- MASTER SHARED WIDGET RENDERER ---
export const WorkspaceWidgetRenderer: React.FC<WorkspaceWidgetRendererProps> = React.memo(
  ({ widget, tenant, session, activePage, isBuilderCanvas = false, globalFilters }) => {
    const navigate = useNavigate();
    const { user: platformUser } = usePlatform();

    const drillDownToModule = (kpi: any) => {
      if (isBuilderCanvas) return;
      const targetModId = kpi?.sourceConfig?.moduleId;
      if (targetModId) navigate(`/workspace/modules/${targetModId}`);
    };

    switch (widget.type) {
      case 'stats-grid':
        return <StatsGridWidget tenant={tenant} session={session} />;

      case 'active-workflows':
        return (
          <ActiveWorkflowsWidget
            widget={widget}
            tenant={tenant}
            session={session}
            isBuilderCanvas={isBuilderCanvas}
          />
        );

      case 'work-queue':
      case 'queue':
        return (
          <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden rounded-xl">
            {widget.properties?.queueId || widget.properties?.queueConfig ? (
              <QueueRenderer
                name={widget.title}
                queueId={widget.properties.queueId}
                queueConfig={widget.properties.queueConfig}
                moduleId={widget.properties?.moduleId}
                moduleIds={widget.properties?.moduleIds}
                isUnifiedQueue={widget.properties?.isUnifiedQueue}
                showHeader={widget.properties?.showHeader ?? true}
                pageSize={widget.properties?.pageSize || 15}
                readOnly={isBuilderCanvas}
                className="w-full h-full flex-1"
              />
            ) : (
              <WorkQueue
                isWidget={true}
                widgetTitle={widget.title}
                widgetProperties={widget.properties}
                className="w-full h-full"
              />
            )}
          </div>
        );

      case 'module-table':
        return (
          <ModuleTableWidget
            widget={widget}
            tenant={tenant}
            session={session}
            isBuilderCanvas={isBuilderCanvas}
            globalFilters={globalFilters}
          />
        );

      case 'module-creator':
        return (
          <ModuleCreatorWidget
            widget={widget}
            tenant={tenant}
            session={session}
            isBuilderCanvas={isBuilderCanvas}
          />
        );

      case 'rich-text':
        return (
          <WidgetShell title={widget.title || 'Noticeboard'} icon={<Icons.AlignLeft size={15} />}>
            <div
              className="flex-1 min-h-0 overflow-y-auto custom-scrollbar prose dark:prose-invert max-w-none text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed"
              dangerouslySetInnerHTML={{
                __html: sanitizeHtml(
                  widget.properties?.content ||
                    '<p class="text-zinc-400">Add announcements or team guidance in the properties panel.</p>'
                ),
              }}
            />
          </WidgetShell>
        );

      case 'chart':
        return (
          <ChartWidget
            widget={widget}
            tenant={tenant}
            session={session}
            globalFilters={globalFilters}
          />
        );

      case 'global-metric': {
        const metricConfig: GlobalMetricEmbedConfig = widget.properties?.metricConfig || {
          kpiId: widget.properties?.kpiId || '',
          variant: widget.properties?.variant || 'standard',
        };
        return (
          <div className="h-full w-full">
            <GlobalMetricEmbed
              config={metricConfig}
              editMode={isBuilderCanvas}
              onDrillDown={drillDownToModule}
            />
          </div>
        );
      }

      case 'global-metric-strip': {
        const metrics: GlobalMetricEmbedConfig[] = Array.isArray(widget.properties?.metrics)
          ? widget.properties.metrics
          : [];
        const layoutMode = widget.properties?.layoutMode || 'grid';
        if (layoutMode === 'ribbon') {
          return (
            <div className="h-full w-full flex items-center">
              {metrics.length > 0 ? (
                <KpiRibbon metrics={metrics} variant="strip" onDrillDown={drillDownToModule} />
              ) : (
                <GlobalMetricEmbed config={{ kpiId: '', variant: 'strip' }} editMode={isBuilderCanvas} />
              )}
            </div>
          );
        }
        const cols = Math.min(4, Math.max(1, metrics.length || 3));
        return (
          <div
            className={cn(
              'grid gap-3.5 h-full w-full',
              cols === 1
                ? 'grid-cols-1'
                : cols === 2
                ? 'grid-cols-1 sm:grid-cols-2'
                : cols === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
            )}
          >
            {metrics.length > 0 ? (
              metrics.map((cfg, idx) => (
                <GlobalMetricEmbed
                  key={`${cfg.kpiId || 'm'}_${idx}`}
                  config={{ ...cfg, variant: cfg.variant || 'compact' }}
                  editMode={isBuilderCanvas}
                  onDrillDown={drillDownToModule}
                />
              ))
            ) : (
              <GlobalMetricEmbed config={{ kpiId: '', variant: 'compact' }} editMode={isBuilderCanvas} />
            )}
          </div>
        );
      }

      case 'report':
        return <ReportWidgetEmbed widget={widget} tenant={tenant} session={session} />;

      case 'standalone-form':
        return (
          <WidgetShell
            title={widget.title || 'Form'}
            subtitle={widget.properties?.subtitle}
            icon={<Icons.FileText size={15} />}
          >
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
              <FormRenderer
                formId={widget.properties?.formId || widget.formId}
                form={widget.properties?.form}
                title={undefined}
                subtitle={undefined}
                fields={
                  widget.properties?.formId || widget.properties?.form
                    ? undefined
                    : widget.properties?.fields || [
                        { id: 'name', label: 'Full Name', type: 'text', required: true, colSpan: 6 },
                        { id: 'email', label: 'Email Address', type: 'email', required: true, colSpan: 6 },
                        { id: 'comments', label: 'Comments', type: 'textarea', required: false, colSpan: 12 },
                      ]
                }
                readOnly={isBuilderCanvas}
                isPreviewMode={isBuilderCanvas}
                context={{
                  user: platformUser,
                  source: `Workspace Page (${activePage?.name || 'Page'})`,
                }}
                onSubmit={(_vals, resp) => {
                  toast.success(
                    resp?.customerRef
                      ? `Form submitted. Reference: ${resp.customerRef}`
                      : 'Form submitted successfully.'
                  );
                }}
              />
            </div>
          </WidgetShell>
        );

      case 'search-view':
      case 'search-widget':
      case 'advanced-search':
        if (!widget.properties?.searchId) {
          return (
            <WidgetShell title={widget.title || 'Saved Search'} icon={<Search size={15} />}>
              <WidgetEmptyState
                icon={<Search size={18} />}
                title="No saved search selected"
                description="Choose a Saved Search in the properties panel to embed live search results."
              />
            </WidgetShell>
          );
        }
        return (
          <div className="w-full h-full flex flex-col overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <SearchRenderer
              searchId={widget.properties.searchId}
              title={widget.title}
              displayMode={widget.properties?.displayMode || 'full'}
              layout={widget.properties?.layout || 'table'}
              presetParameters={widget.properties?.presetParameters}
              lockedParameters={widget.properties?.lockedParameters}
              className="w-full h-full flex-1"
            />
          </div>
        );

      case 'accessible-modules':
      case 'module-directory':
        return <AccessibleModulesWidget widget={widget} isBuilderCanvas={isBuilderCanvas} />;

      case 'hero':
        return <HeroBannerWidget widget={widget} isBuilderCanvas={isBuilderCanvas} />;

      case 'faq':
        return <FaqWidget widget={widget} />;

      case 'quick-actions':
        return (
          <QuickActionsWidget
            widget={widget}
            tenant={tenant}
            session={session}
            isBuilderCanvas={isBuilderCanvas}
          />
        );

      case 'tabs-container':
        return <TabsContainerWidget widget={widget} />;

      case 'people-directory':
        return <PeopleDirectoryWidget widget={widget} />;

      case 'connector-data':
        return <ConnectorDataWidget widget={widget} tenant={tenant} session={session} />;

      default:
        return (
          <WidgetShell title={widget.title || 'Widget'} icon={<AlertCircle size={15} />}>
            <WidgetEmptyState
              icon={<AlertCircle size={18} />}
              title={`Unsupported widget: ${widget.type}`}
              description="Update or remove this widget in Page Studio."
            />
          </WidgetShell>
        );
    }
  }
);
