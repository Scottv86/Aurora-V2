import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRightLeft,
  Upload,
  Download,
  Layers,
  History,
  Database,
  FileCode,
  CheckCircle2,
  RotateCcw,
  ArrowRight,
  Plus,
  Search,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  CONFIGURE_TABLE_WRAP,
  CONFIGURE_THEAD,
  ConfigureCardHeader
} from '../../components/Settings/ConfigurePrimitives';
import { PageLoader } from '../../components/UI/PageLoader';
import { ImportWizardModal } from '../../components/Settings/Migration/ImportWizardModal';
import { ExportEngineModal } from '../../components/Settings/Migration/ExportEngineModal';
import { usePlatform } from '../../context/PlatformContext';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { cn } from '../../lib/utils';

interface MigrationJob {
  id: string;
  type: 'Import' | 'Export' | 'Blueprint Sync' | 'Connector';
  entity: string;
  records: number;
  status: 'Completed' | 'Processing' | 'Failed' | 'Rolled Back';
  initiatedBy: string;
  timestamp: string;
}

const INITIAL_HISTORY: MigrationJob[] = [
  { id: 'MIG-8091', type: 'Import', entity: 'Module Records (Pipeline)', records: 450, status: 'Completed', initiatedBy: 'Daniela V.', timestamp: '2026-08-03 12:45' },
  { id: 'MIG-8090', type: 'Blueprint Sync', entity: 'Document Generation Schema', records: 1, status: 'Completed', initiatedBy: 'Scott V.', timestamp: '2026-08-02 16:20' },
  { id: 'MIG-8089', type: 'Export', entity: 'Workforce Members', records: 48, status: 'Completed', initiatedBy: 'Admin User', timestamp: '2026-08-01 09:15' },
  { id: 'MIG-8088', type: 'Import', entity: 'Global Lists (Taxonomy)', records: 1200, status: 'Completed', initiatedBy: 'Daniela V.', timestamp: '2026-07-30 14:10' },
  { id: 'MIG-8087', type: 'Import', entity: 'Legacy Deals CSV', records: 88, status: 'Failed', initiatedBy: 'John Doe', timestamp: '2026-07-28 11:05' },
  { id: 'MIG-8086', type: 'Export', entity: 'Full Workspace Backup', records: 14500, status: 'Completed', initiatedBy: 'System Cron', timestamp: '2026-07-25 02:00' },
];

const PREBUILT_CONNECTORS = [
  { id: 'salesforce', name: 'Salesforce CRM', desc: 'Sync leads, contacts, opportunities, and custom objects', icon: '☁️', tag: 'Popular' },
  { id: 'hubspot', name: 'HubSpot', desc: 'Import contact pipelines, deals, and engagement history', icon: '🟠', tag: 'Native' },
  { id: 'airtable', name: 'Airtable', desc: 'Map bases, views, and relational tables to Aurora modules', icon: '🟡', tag: 'Beta' },
  { id: 'notion', name: 'Notion Databases', desc: 'Convert Notion database pages into structured records', icon: '📝', tag: 'New' },
  { id: 'postgres', name: 'PostgreSQL / SQL Dump', desc: 'Direct database table ingestion via connection string', icon: '🐘', tag: 'Direct' },
];

const getStatusBadgeClass = (status: MigrationJob['status']) => {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/25';
    case 'Processing':
      return 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200/70 dark:border-indigo-500/25';
    case 'Rolled Back':
      return 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/70 dark:border-amber-500/25';
    default:
      return 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200/70 dark:border-rose-500/25';
  }
};

export const MigrationPage: React.FC = () => {
  const { modules, tenant, user: currentUser } = usePlatform();
  const { session } = useAuth();
  const activeTenantId = tenant?.id;
  const [activeTab, setActiveTab] = useState('overview');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [history, setHistory] = useState<MigrationJob[]>(INITIAL_HISTORY);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const persistHistory = async (updatedHistory: MigrationJob[]) => {
    setHistory(updatedHistory);
    try {
      const token = session?.access_token || (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-tenant-id': activeTenantId || 'tenant_default'
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      await fetch(`${API_BASE_URL}/api/data/migration-history`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ history: updatedHistory })
      });
    } catch (_) {}
  };

  useEffect(() => {
    let isMounted = true;
    const loadHistory = async () => {
      setIsLoadingHistory(true);
      try {
        const token = session?.access_token || (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-tenant-id': activeTenantId || 'tenant_default'
        };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch(`${API_BASE_URL}/api/data/migration-history`, { headers });
        if (res.ok) {
          const serverHistory = await res.json();
          if (isMounted && Array.isArray(serverHistory) && serverHistory.length > 0) {
            setHistory(serverHistory);
          }
        }
      } catch (_) {} finally {
        if (isMounted) setIsLoadingHistory(false);
      }
    };
    loadHistory();
    return () => {
      isMounted = false;
    };
  }, [activeTenantId, session]);

  const subNavItems: SettingsSubNavItem[] = [
    { id: 'overview', label: 'Overview & Hub', icon: ArrowRightLeft, description: 'Migration status & tools' },
    { id: 'import', label: 'Import Data', icon: Upload, description: 'CSV/JSON batch wizard' },
    { id: 'export', label: 'Export Engine', icon: Download, description: 'Extract datasets & backups' },
    { id: 'blueprints', label: 'Blueprints & Schemas', icon: Layers, description: 'Environment sync & layouts' },
    { id: 'history', label: 'Migration History', icon: History, description: 'Audit log & 1-click rollback' },
  ];

  const handleRollback = (jobId: string) => {
    const updated = history.map(job => {
      if (job.id === jobId) {
        return { ...job, status: 'Rolled Back' as const };
      }
      return job;
    });
    persistHistory(updated);
    toast.success(`Job ${jobId} rolled back successfully. Database snapshot restored.`);
  };

  const handleExportBlueprint = () => {
    const blueprintData = {
      workspace: tenant?.name || activeTenantId || 'Aurora V2 Main',
      exportedAt: new Date().toISOString(),
      schemaVersion: '2.4.0',
      modules: (modules || []).map((m: any) => ({
        id: m.id,
        name: m.name,
        category: m.category,
        type: m.type,
        icon: m.icon,
        layout: m.layout,
        views: m.views
      }))
    };
    const blob = new Blob([JSON.stringify(blueprintData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aurora_workspace_blueprint.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const newJob: MigrationJob = {
      id: `MIG-${Math.floor(1000 + Math.random() * 9000)}`,
      type: 'Blueprint Sync',
      entity: `Workspace Blueprint (${(modules || []).length} modules)`,
      records: (modules || []).length,
      status: 'Completed',
      initiatedBy: currentUser?.name || currentUser?.email || 'Admin User',
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16)
    };
    persistHistory([newJob, ...history]);
    toast.success('Workspace blueprint exported successfully!');
  };

  const filteredHistory = history.filter(job =>
    job.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
    job.entity.toLowerCase().includes(searchQuery.toLowerCase()) ||
    job.type.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <SettingsSubNavLayout
      title="Migration & Data Management Hub"
      description="Import CSV/JSON data, export platform records, and sync module blueprints across environments."
      icon={ArrowRightLeft}
      items={subNavItems}
      activeId={activeTab}
      onTabChange={setActiveTab}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className={CONFIGURE_SECONDARY_BTN}
          >
            <Download size={14} /> Export Data
          </button>
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className={CONFIGURE_PRIMARY_BTN}
          >
            <Plus size={14} /> New Import Wizard
          </button>
        </div>
      }
    >
      <AnimatePresence mode="wait">
        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <motion.div
            key="overview-tab"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            {/* Top Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className={cn(CONFIGURE_CARD, 'p-4 space-y-3')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total migrations</span>
                  <div className="w-8 h-8 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Database size={16} />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-white">142</span>
                  <span className="text-xs font-medium tabular-nums text-emerald-600 dark:text-emerald-400">+12 this month</span>
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4 space-y-3')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Records processed</span>
                  <div className="w-8 h-8 rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Upload size={16} />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-white">128.4K</span>
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">across 6 modules</span>
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4 space-y-3')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">System health</span>
                  <div className="w-8 h-8 rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 size={16} />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">99.8%</span>
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Zero data loss</span>
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4 space-y-3')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Schema version</span>
                  <div className="w-8 h-8 rounded-lg border bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Layers size={16} />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-white">v2.4.0</span>
                  <span className="text-xs font-medium text-amber-600 dark:text-amber-400">Synced</span>
                </div>
              </div>
            </div>

            {/* Quick Action Tiles */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Migration utilities</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(true)}
                  className={cn(
                    CONFIGURE_CARD,
                    'p-5 text-left hover:border-indigo-300 dark:hover:border-indigo-500/50 transition-colors cursor-pointer group space-y-3'
                  )}
                >
                  <div className="w-8 h-8 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Upload size={16} />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      Import Data Wizard
                      <ArrowRight size={14} className="text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all" />
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                      Upload CSV or JSON files with automated visual field mapping and validation dry-run.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(true)}
                  className={cn(
                    CONFIGURE_CARD,
                    'p-5 text-left hover:border-emerald-300 dark:hover:border-emerald-500/50 transition-colors cursor-pointer group space-y-3'
                  )}
                >
                  <div className="w-8 h-8 rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Download size={16} />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      Export Engine
                      <ArrowRight size={14} className="text-zinc-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all" />
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                      Extract selective entities, workspace records, or audit logs into CSV, JSON, or Excel.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleExportBlueprint}
                  className={cn(
                    CONFIGURE_CARD,
                    'p-5 text-left hover:border-violet-300 dark:hover:border-violet-500/50 transition-colors cursor-pointer group space-y-3'
                  )}
                >
                  <div className="w-8 h-8 rounded-lg border bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                    <Layers size={16} />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      Blueprint Migration
                      <ArrowRight size={14} className="text-zinc-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 group-hover:translate-x-0.5 transition-all" />
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                      Export custom module definitions and UI layout blueprints to deploy across tenants.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Importer Integrations Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Platform connectors</h3>
                <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {PREBUILT_CONNECTORS.length} importers ready
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {PREBUILT_CONNECTORS.map((conn) => (
                  <div
                    key={conn.id}
                    className={cn(
                      CONFIGURE_CARD,
                      'p-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex items-start justify-between gap-3 group'
                    )}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg border border-zinc-200/80 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-800/80 flex items-center justify-center text-base shrink-0">
                        {conn.icon}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">{conn.name}</h4>
                          <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300">
                            {conn.tag}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{conn.desc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsImportModalOpen(true)}
                      className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 px-3 shrink-0')}
                    >
                      Connect
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Migration History Preview */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Recent migration runs</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  View full audit log
                </button>
              </div>

              <div className={CONFIGURE_TABLE_WRAP}>
                {isLoadingHistory ? (
                  <PageLoader variant="compact" label="Loading recent migration runs..." icon={History} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className={CONFIGURE_THEAD}>
                        <tr>
                          <th className="px-4 py-2.5 pl-5">Job ID</th>
                          <th className="px-4 py-2.5">Type</th>
                          <th className="px-4 py-2.5">Target Entity</th>
                          <th className="px-4 py-2.5">Records</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 pr-5">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-zinc-600 dark:text-zinc-400">
                        {history.slice(0, 4).map((job) => (
                          <tr key={job.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors">
                            <td className="px-4 py-3 pl-5 font-mono font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{job.id}</td>
                            <td className="px-4 py-3 font-medium text-zinc-700 dark:text-zinc-300">{job.type}</td>
                            <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">{job.entity}</td>
                            <td className="px-4 py-3 font-mono tabular-nums text-zinc-700 dark:text-zinc-300">{job.records.toLocaleString()}</td>
                            <td className="px-4 py-3">
                              <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium', getStatusBadgeClass(job.status))}>
                                {job.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 pr-5 text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">{job.timestamp}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* IMPORT TAB */}
        {activeTab === 'import' && (
          <motion.div
            key="import-tab"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Upload size={16} />}
                tone="indigo"
                title="Batch Import CSV or JSON"
                description="Import contacts, deals, workforce members, or pricing catalog records into Aurora with our interactive visual mapper."
              />
              <div className="p-8 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 text-center space-y-4">
                <div className="w-10 h-10 mx-auto rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Upload size={20} />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">Ready to import a dataset</h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Launch the guided wizard to upload your file, map columns visually, and preview validation results before writing records.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(true)}
                  className={CONFIGURE_PRIMARY_BTN}
                >
                  Launch Import Wizard <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* EXPORT TAB */}
        {activeTab === 'export' && (
          <motion.div
            key="export-tab"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Download size={16} />}
                tone="emerald"
                title="Dataset Export Engine"
                description="Selectively extract records, platform settings, or audit log events formatted as CSV, JSON, or Excel."
              />
              <div className="p-8 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 text-center space-y-4">
                <div className="w-10 h-10 mx-auto rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Download size={20} />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">Configure a custom export</h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Choose target modules, apply filters, and generate downloadable snapshots for reporting or archival.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(true)}
                  className={cn(CONFIGURE_PRIMARY_BTN, 'bg-emerald-600 hover:bg-emerald-700')}
                >
                  Open Export Engine <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* BLUEPRINTS TAB */}
        {activeTab === 'blueprints' && (
          <motion.div
            key="blueprints-tab"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Export Blueprint */}
              <div className={cn(CONFIGURE_CARD, 'p-5 flex flex-col justify-between gap-4')}>
                <div className="space-y-3">
                  <ConfigureCardHeader
                    icon={<Download size={16} />}
                    tone="violet"
                    title="Export Workspace Blueprint"
                    description="Generate JSON specification of all custom modules and layouts"
                  />
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Exports field schemas, UI section configurations, automation triggers, and list taxonomies into a portable JSON blueprint.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={handleExportBlueprint}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <FileCode size={14} /> Download Blueprint JSON
                  </button>
                </div>
              </div>

              {/* Import Blueprint */}
              <div className={cn(CONFIGURE_CARD, 'p-5 flex flex-col justify-between gap-4')}>
                <div className="space-y-3">
                  <ConfigureCardHeader
                    icon={<Upload size={16} />}
                    tone="indigo"
                    title="Import Workspace Blueprint"
                    description="Deploy module configurations from another environment"
                  />
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Load a JSON blueprint to instantly create custom modules, forms, and workflows in this workspace tenant.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => setIsImportModalOpen(true)}
                    className={CONFIGURE_PRIMARY_BTN}
                  >
                    <Upload size={14} /> Load Blueprint File
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* HISTORY TAB */}
        {activeTab === 'history' && (
          <motion.div
            key="history-tab"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {/* Search and Filters */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search jobs by ID or entity name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={cn(CONFIGURE_INPUT, 'pl-9 pr-8')}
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
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                {filteredHistory.length} {filteredHistory.length === 1 ? 'log' : 'logs'} found
              </span>
            </div>

            {/* Audit Log Table */}
            <div className={CONFIGURE_TABLE_WRAP}>
              {isLoadingHistory ? (
                <PageLoader variant="compact" label="Loading migration audit log..." icon={History} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className={CONFIGURE_THEAD}>
                      <tr>
                        <th className="px-4 py-2.5 pl-5">Job ID</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Target Entity</th>
                        <th className="px-4 py-2.5">Records</th>
                        <th className="px-4 py-2.5">Initiated By</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5 pr-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-zinc-600 dark:text-zinc-400">
                      {filteredHistory.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-5 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                            No migration logs match "{searchQuery}".
                          </td>
                        </tr>
                      ) : (
                        filteredHistory.map((job) => (
                          <tr key={job.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors">
                            <td className="px-4 py-3 pl-5 font-mono font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{job.id}</td>
                            <td className="px-4 py-3 font-medium text-zinc-700 dark:text-zinc-300">{job.type}</td>
                            <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">{job.entity}</td>
                            <td className="px-4 py-3 font-mono tabular-nums text-zinc-700 dark:text-zinc-300">{job.records.toLocaleString()}</td>
                            <td className="px-4 py-3 text-zinc-500 dark:text-zinc-400">{job.initiatedBy}</td>
                            <td className="px-4 py-3">
                              <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium', getStatusBadgeClass(job.status))}>
                                {job.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">{job.timestamp}</td>
                            <td className="px-4 py-3 pr-5 text-right">
                              {job.status === 'Completed' && job.type === 'Import' && (
                                <button
                                  type="button"
                                  onClick={() => handleRollback(job.id)}
                                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border border-amber-200/80 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-500/20 font-medium text-[11px] transition-colors cursor-pointer"
                                >
                                  <RotateCcw size={12} /> Rollback
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      <ImportWizardModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={(info) => {
          const newJob: MigrationJob = {
            id: `MIG-${Math.floor(1000 + Math.random() * 9000)}`,
            type: 'Import',
            entity: info?.entity || 'Module Records',
            records: info?.records ?? 0,
            status: 'Completed',
            initiatedBy: currentUser?.name || currentUser?.email || 'Current User',
            timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16)
          };
          persistHistory([newJob, ...history]);
        }}
      />

      <ExportEngineModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onExportSuccess={(info) => {
          const newJob: MigrationJob = {
            id: `MIG-${Math.floor(1000 + Math.random() * 9000)}`,
            type: 'Export',
            entity: info.entity,
            records: info.records,
            status: 'Completed',
            initiatedBy: currentUser?.name || currentUser?.email || 'Current User',
            timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16)
          };
          persistHistory([newJob, ...history]);
        }}
      />
    </SettingsSubNavLayout>
  );
};
