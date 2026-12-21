import React, { useState, useEffect, useMemo } from 'react';
import * as LucideIcons from 'lucide-react';
import {
  Search,
  X,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Monitor,
  Tablet,
  Smartphone,
  Eye,
  Shield,
  Users,
  Briefcase,
  UserCheck,
  Compass,
  RefreshCw,
  BarChart3,
  MousePointerClick,
} from 'lucide-react';
import { AuroraModal } from '../UI/AuroraModal';
import { Button } from '../UI/Primitives';
import { WorkspaceSidebarMenu } from '../Navigation/WorkspaceSidebarMenu';
import { TopMegaMenu } from '../Navigation/TopMegaMenu';
import { cn } from '../../lib/utils';
import { API_BASE_URL } from '../../config';
import { MenuSection } from '../../types/menu';

export const CURATED_MENU_ICONS = [
  'LayoutDashboard', 'Home', 'Compass', 'Layers', 'Box', 'Boxes',
  'Users', 'UserCheck', 'Building2', 'Briefcase', 'Shield', 'Lock',
  'ClipboardList', 'ListChecks', 'ListOrdered', 'CheckSquare', 'FileText', 'Files',
  'Inbox', 'Mail', 'MessageSquare', 'Bell', 'Calendar', 'Clock',
  'BarChart3', 'BarChart2', 'LineChart', 'PieChart', 'TrendingUp', 'Activity',
  'Database', 'Table2', 'Folder', 'FolderOpen', 'BookOpen', 'Library',
  'Search', 'Filter', 'Sparkles', 'Bot', 'Cpu', 'Zap',
  'Workflow', 'GitBranch', 'Plug', 'Webhook', 'Globe', 'Link2',
  'ExternalLink', 'Settings', 'Sliders', 'Wrench', 'Tag', 'Bookmark',
  'Star', 'Heart', 'Award', 'Target', 'Ticket', 'Headphones',
  'CreditCard', 'Receipt', 'ShoppingCart', 'Package', 'Truck', 'MapPin',
  'HelpCircle', 'Info', 'Terminal', 'Code',
];

export const MenuIconPicker: React.FC<{
  value: string;
  onChange: (iconName: string) => void;
}> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return CURATED_MENU_ICONS;
    return CURATED_MENU_ICONS.filter((name) => name.toLowerCase().includes(q));
  }, [query]);

  const ActiveIcon = (LucideIcons as any)[value] || LucideIcons.Circle;

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 rounded-xl px-3 py-2 text-xs text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <ActiveIcon size={14} className="text-indigo-500 shrink-0" />
          <span className="truncate font-medium">{value || 'Choose icon'}</span>
        </span>
        <span className="text-[10px] text-zinc-400">{open ? 'Hide' : 'Browse'}</span>
      </button>

      {open && (
        <div className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 space-y-2 shadow-sm">
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search icons..."
              className="w-full pl-7 pr-2.5 py-1.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px] outline-none focus:border-indigo-500 text-zinc-900 dark:text-zinc-100"
            />
          </div>
          <div className="grid grid-cols-6 gap-1 max-h-40 overflow-y-auto custom-scrollbar">
            {filtered.map((iconName) => {
              const IconComp = (LucideIcons as any)[iconName] || LucideIcons.Circle;
              const isSelected = value === iconName;
              return (
                <button
                  key={iconName}
                  type="button"
                  title={iconName}
                  onClick={() => {
                    onChange(iconName);
                    setOpen(false);
                  }}
                  className={cn(
                    'h-8 rounded-lg flex items-center justify-center border transition-all cursor-pointer',
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-zinc-50/60 dark:bg-zinc-900 border-transparent hover:border-indigo-300 dark:hover:border-indigo-500/40 text-zinc-600 dark:text-zinc-300'
                  )}
                >
                  <IconComp size={14} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export interface MenuHealthIssueItem {
  scopeType: string;
  scopeId: string;
  sectionId: string;
  sectionTitle: string;
  itemId: string;
  label: string;
  to: string;
  assetType: string;
  reason: string;
}

export const MenuHealthModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  issues: MenuHealthIssueItem[];
  totalItems: number;
  loading: boolean;
  onRefresh: () => void;
  onSelectIssue: (issue: MenuHealthIssueItem) => void;
  onRemoveBrokenInCurrentScope: () => void;
  activeScopeType: string;
  activeScopeId: string;
}> = ({
  isOpen,
  onClose,
  issues,
  totalItems,
  loading,
  onRefresh,
  onSelectIssue,
  onRemoveBrokenInCurrentScope,
  activeScopeType,
  activeScopeId,
}) => {
  const currentScopeIssues = issues.filter(
    (i) => i.scopeType === activeScopeType && (i.scopeId || '') === (activeScopeId || '')
  );

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[82vh]"
    >
      <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            {issues.length > 0 ? (
              <AlertTriangle size={16} className="text-amber-500" />
            ) : (
              <CheckCircle2 size={16} className="text-emerald-500" />
            )}
            Menu Link Health Audit
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Checked {totalItems} menu {totalItems === 1 ? 'item' : 'items'} across all workspace menus.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Re-run health check"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="px-5 py-4 overflow-y-auto custom-scrollbar flex-1 space-y-2.5">
        {issues.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 size={20} />
            </div>
            <p className="text-sm font-medium text-zinc-900 dark:text-white">All menu links are healthy</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Every linked module, page, queue, report, site, and saved search resolved cleanly.
            </p>
          </div>
        ) : (
          issues.map((issue, idx) => (
            <div
              key={`${issue.itemId}-${idx}`}
              onClick={() => onSelectIssue(issue)}
              className="p-3 rounded-xl border border-amber-200/80 dark:border-amber-500/25 bg-amber-50/40 dark:bg-amber-500/5 hover:border-amber-400 transition-colors cursor-pointer flex items-start justify-between gap-3"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-white">{issue.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                    {issue.scopeType === 'default' ? 'Default Menu' : `${issue.scopeType}: ${issue.scopeId}`}
                  </span>
                  <span className="text-[10px] text-zinc-400">in {issue.sectionTitle}</span>
                </div>
                <p className="text-xs text-amber-700 dark:text-amber-400">{issue.reason}</p>
                <p className="text-[11px] font-mono text-zinc-400 truncate">{issue.to}</p>
              </div>
              <span className="text-[10px] font-medium uppercase px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                {issue.assetType}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
        {currentScopeIssues.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onRemoveBrokenInCurrentScope}
            className="text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 gap-1.5"
          >
            <Trash2 size={13} />
            Remove {currentScopeIssues.length} Broken {currentScopeIssues.length === 1 ? 'Link' : 'Links'} in This Menu
          </Button>
        ) : (
          <span />
        )}
        <Button variant="secondary" size="sm" onClick={onClose}>
          Done
        </Button>
      </div>
    </AuroraModal>
  );
};

export const MenuPreviewAsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  tenantId?: string;
  token?: string;
  layoutStyle: 'sidebar' | 'slim' | 'top';
  showBreadcrumbs: boolean;
  permissionGroups: Array<{ id: string; name: string }>;
  teams: any[];
  positions: any[];
  members: any[];
  fallbackSections: MenuSection[];
}> = ({
  isOpen,
  onClose,
  tenantId,
  token,
  layoutStyle,
  showBreadcrumbs,
  permissionGroups,
  teams,
  positions,
  members,
  fallbackSections,
}) => {
  const [simType, setSimType] = useState<'default' | 'role' | 'team' | 'position' | 'user'>('default');
  const [simId, setSimId] = useState('');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [resolvedSections, setResolvedSections] = useState<MenuSection[]>(fallbackSections);
  const [matchedScopeLabel, setMatchedScopeLabel] = useState('Default Workspace Menu');
  const [loading, setLoading] = useState(false);
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen) return;
    if (simType === 'default' || !simId || !tenantId) {
      setResolvedSections(fallbackSections);
      setMatchedScopeLabel('Default Workspace Menu (unsaved draft included)');
      return;
    }

    let cancelled = false;
    const runSimulation = async () => {
      setLoading(true);
      try {
        const paramKey =
          simType === 'role'
            ? 'roleId'
            : simType === 'team'
              ? 'teamId'
              : simType === 'position'
                ? 'positionId'
                : 'userId';
        const res = await fetch(
          `${API_BASE_URL}/api/menus/resolved?${paramKey}=${encodeURIComponent(simId)}`,
          {
            headers: {
              'x-tenant-id': tenantId,
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          }
        );
        if (res.ok && !cancelled) {
          const data = await res.json();
          setResolvedSections(data?.menuConfig?.sections || []);
          const ms = data?.matchedScope;
          setMatchedScopeLabel(
            ms?.type === 'default'
              ? 'Resolved via Default Workspace Menu'
              : `Resolved via ${ms?.type} override (${ms?.id})`
          );
        }
      } catch {
        if (!cancelled) setResolvedSections(fallbackSections);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    runSimulation();
    return () => {
      cancelled = true;
    };
  }, [isOpen, simType, simId, tenantId, token, fallbackSections]);

  const frameWidth =
    viewport === 'mobile' ? 'max-w-[390px]' : viewport === 'tablet' ? 'max-w-[780px]' : 'max-w-full';

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-6xl w-[94vw] h-[88vh] bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col overflow-hidden"
    >
      {/* Top Bar */}
      <div className="h-12 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Eye size={15} className="text-indigo-500 shrink-0" />
          <span className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
            End-User Menu Preview
          </span>
          <span className="hidden md:inline-flex text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
            {matchedScopeLabel}
          </span>
        </div>

        {/* Viewport Switcher */}
        <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
          {[
            { id: 'desktop', icon: Monitor, label: 'Desktop' },
            { id: 'tablet', icon: Tablet, label: 'Tablet' },
            { id: 'mobile', icon: Smartphone, label: 'Mobile' },
          ].map((vp) => {
            const Icon = vp.icon;
            return (
              <button
                key={vp.id}
                type="button"
                onClick={() => setViewport(vp.id as any)}
                title={vp.label}
                className={cn(
                  'p-1.5 rounded-md transition-all cursor-pointer',
                  viewport === vp.id
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                <Icon size={14} />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Preview-As Audience Bar */}
      <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 flex flex-wrap items-center gap-2.5 shrink-0 text-xs">
        <span className="font-medium text-zinc-500 dark:text-zinc-400">Preview as:</span>
        <div className="flex items-center gap-1">
          {[
            { id: 'default', label: 'Current Draft', icon: Compass },
            { id: 'role', label: 'Role', icon: Shield },
            { id: 'team', label: 'Team', icon: Users },
            { id: 'position', label: 'Position', icon: Briefcase },
            { id: 'user', label: 'Person', icon: UserCheck },
          ].map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSimType(opt.id as any);
                  setSimId('');
                }}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                  simType === opt.id
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                )}
              >
                <Icon size={12} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {simType !== 'default' && (
          <select
            value={simId}
            onChange={(e) => setSimId(e.target.value)}
            className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500"
          >
            <option value="">Select {simType}...</option>
            {simType === 'role' && (
              <>
                {permissionGroups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
                <option value="ADMIN">Workspace Admin</option>
                <option value="USER">Standard Member</option>
              </>
            )}
            {simType === 'team' && teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            {simType === 'position' && positions.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            {simType === 'user' && members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        )}
      </div>

      {/* Live Preview Canvas */}
      <div className="flex-1 overflow-auto p-6 flex justify-center bg-zinc-100/70 dark:bg-zinc-950">
        <div
          className={cn(
            'w-full h-full min-h-[480px] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm overflow-hidden flex flex-col transition-all duration-200',
            frameWidth
          )}
        >
          {layoutStyle === 'top' ? (
            <>
              <div className="h-12 border-b border-zinc-200 dark:border-zinc-800 px-4 flex items-center bg-white dark:bg-zinc-900 shrink-0">
                <TopMegaMenu
                  menuConfig={{ sections: resolvedSections }}
                  isDeveloper={false}
                  studio={{ mode: 'preview' }}
                />
              </div>
              <div className="flex-1 p-6 bg-zinc-50/50 dark:bg-zinc-950/50">
                {showBreadcrumbs && (
                  <div className="text-xs text-zinc-400 mb-4">Workspace / Overview</div>
                )}
                <div className="h-40 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-xs text-zinc-400">
                  {loading ? 'Resolving menu for selected audience...' : 'Workspace content area'}
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 min-h-0">
              <aside
                className={cn(
                  'border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-y-auto p-3 shrink-0',
                  layoutStyle === 'slim' ? 'w-16' : 'w-64'
                )}
              >
                <WorkspaceSidebarMenu
                  sections={resolvedSections}
                  collapsed={layoutStyle === 'slim'}
                  isActive={() => false}
                  expandedItems={expandedItems}
                  onToggleExpand={(id) => setExpandedItems((p) => ({ ...p, [id]: !p[id] }))}
                  collapsedSections={collapsedSections}
                  onToggleSectionCollapse={(id) => setCollapsedSections((p) => ({ ...p, [id]: !p[id] }))}
                  studio={{ mode: 'preview' }}
                />
              </aside>
              <div className="flex-1 p-6 bg-zinc-50/50 dark:bg-zinc-950/50">
                {showBreadcrumbs && (
                  <div className="text-xs text-zinc-400 mb-4">Workspace / Overview</div>
                )}
                <div className="h-40 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-xs text-zinc-400">
                  {loading ? 'Resolving menu for selected audience...' : 'Workspace content area'}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AuroraModal>
  );
};

export interface MenuAnalyticsData {
  totalClicks: number;
  updatedAt: string | null;
  items: Record<string, { itemId: string; label: string; to: string; clicks: number; lastClickedAt?: string }>;
  topItems: Array<{ itemId: string; label: string; to: string; clicks: number; lastClickedAt?: string }>;
  unusedItems: Array<{ sectionId: string; sectionTitle: string; itemId: string; label: string; to: string }>;
}

export const MenuAnalyticsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  analytics: MenuAnalyticsData | null;
  loading: boolean;
  onRefresh: () => void;
  onSelectItem: (itemId: string) => void;
}> = ({ isOpen, onClose, analytics, loading, onRefresh, onSelectItem }) => {
  const maxClicks = Math.max(1, ...(analytics?.topItems?.map((i) => i.clicks) || [1]));

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[84vh]"
    >
      <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <BarChart3 size={16} className="text-indigo-500" />
            Menu Usage Analytics
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Track which navigation items your team uses most and spot unused links to simplify your menu.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            title="Refresh analytics"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="px-5 py-4 overflow-y-auto custom-scrollbar flex-1 space-y-5">
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] text-zinc-500">Total Clicks</p>
            <p className="text-lg font-semibold text-zinc-900 dark:text-white mt-0.5">{analytics?.totalClicks ?? 0}</p>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] text-zinc-500">Active Links</p>
            <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {analytics?.topItems?.length ?? 0}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] text-zinc-500">Zero-Click Links</p>
            <p className="text-lg font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
              {analytics?.unusedItems?.length ?? 0}
            </p>
          </div>
        </div>

        {/* Most Used */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
            <MousePointerClick size={13} className="text-indigo-500" />
            Most Used Navigation Items
          </h4>
          {!analytics || analytics.topItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
              No click activity recorded yet. Usage populates automatically as team members navigate Aurora.
            </div>
          ) : (
            <div className="space-y-2">
              {analytics.topItems.map((it) => {
                const pct = Math.max(6, Math.round((it.clicks / maxClicks) * 100));
                return (
                  <div
                    key={it.itemId}
                    onClick={() => {
                      onSelectItem(it.itemId);
                      onClose();
                    }}
                    className="p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/40 hover:border-indigo-400 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-900 dark:text-white truncate">{it.label}</span>
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400 shrink-0 ml-2">
                        {it.clicks} {it.clicks === 1 ? 'click' : 'clicks'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-200/70 dark:bg-zinc-800 overflow-hidden">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Unused / Zero-Click */}
        {analytics && analytics.unusedItems.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              Unused Items ({analytics.unusedItems.length})
            </h4>
            <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar">
              {analytics.unusedItems.map((u) => (
                <button
                  key={u.itemId}
                  type="button"
                  onClick={() => {
                    onSelectItem(u.itemId);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:border-amber-400 text-left text-xs cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200 block truncate">{u.label}</span>
                    <span className="text-[10px] text-zinc-400">in {u.sectionTitle}</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 shrink-0">
                    0 clicks
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end shrink-0">
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </AuroraModal>
  );
};
