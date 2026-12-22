import {
  AlertTriangle,
  Workflow,
  Trash2,
  Database,
  Link,
  Zap,
  Layout,
  Globe,
  BarChart3,
  Target,
  Search,
  Bot,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useState, useEffect } from 'react';
import { PageLoader } from './UI/PageLoader';
import { DATA_API_URL } from '../config';
import { useAuth } from '../hooks/useAuth';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_DANGER_BTN,
} from './UI/AuroraModal';

interface ModuleDependency {
  id: string;
  name: string;
  type: string;
  category: string;
  url?: string;
}

interface ReferencingModule {
  moduleId: string;
  moduleName: string;
  fieldLabel: string;
  fieldId: string;
}

interface DeleteModuleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (deleteLogic: boolean) => void | Promise<void>;
  module: any;
  tenantId: string;
}

export const DeleteModuleModal = ({ isOpen, onClose, onConfirm, module, tenantId }: DeleteModuleModalProps) => {
  const { session } = useAuth();
  const [loading, setLoading] = useState(true);
  const [scanError, setScanError] = useState<string | null>(null);
  const [dependencies, setDependencies] = useState<ModuleDependency[]>([]);
  const [recordCount, setRecordCount] = useState(0);
  const [referencingModules, setReferencingModules] = useState<ReferencingModule[]>([]);
  const [confirmText, setConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (isOpen && module?.id && tenantId) {
      setConfirmText('');
      setIsDeleting(false);
      fetchDependencies();
    }
  }, [isOpen, module?.id, tenantId]);

  const fetchDependencies = async () => {
    setLoading(true);
    setScanError(null);
    try {
      const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
      const response = await fetch(`${DATA_API_URL}/modules/${encodeURIComponent(module.id)}/dependencies`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-tenant-id': tenantId,
        },
      });
      if (!response.ok) {
        throw new Error('Could not check module dependencies.');
      }
      const data = await response.json();
      setRecordCount(typeof data.recordCount === 'number' ? data.recordCount : 0);
      setDependencies(Array.isArray(data.dependencies) ? data.dependencies : []);
      setReferencingModules(Array.isArray(data.referencingModules) ? data.referencingModules : []);
    } catch (error: any) {
      console.error('[DeleteModuleModal] Dependency scan failed:', error);
      setScanError(error?.message || 'Unable to verify dependencies right now.');
      setDependencies([]);
      setRecordCount(0);
      setReferencingModules([]);
    } finally {
      setLoading(false);
    }
  };

  const requiresTypedConfirmation = recordCount > 0 || dependencies.length > 0 || Boolean(scanError);
  const expectedName = String(module?.name || '').trim();
  const isConfirmed = !requiresTypedConfirmation || confirmText.trim().toLowerCase() === expectedName.toLowerCase();

  const handleConfirm = async () => {
    if (!isConfirmed || isDeleting) return;
    setIsDeleting(true);
    try {
      await onConfirm(true);
    } finally {
      setIsDeleting(false);
    }
  };

  const getDependencyIcon = (type: string, category: string) => {
    if (category === 'Workflow') return <Workflow size={14} />;
    if (type === 'automation') return <Zap size={14} />;
    if (type === 'workspace') return <Layout size={14} />;
    if (type === 'site') return <Globe size={14} />;
    if (type === 'report') return <BarChart3 size={14} />;
    if (type === 'kpi') return <Target size={14} />;
    if (type === 'search') return <Search size={14} />;
    if (type === 'agent') return <Bot size={14} />;
    if (category === 'Referencing Module') return <Link size={14} />;
    return <Info size={14} />;
  };

  const nonRefDependencies = dependencies.filter((d) => d.category !== 'Referencing Module');

  return (
    <AuroraModal
      isOpen={Boolean(isOpen && module)}
      onClose={isDeleting ? () => {} : onClose}
      closeOnBackdropClick={!isDeleting}
      className="max-w-lg max-h-[88vh]"
    >
      <AuroraModalHeader
        title={`Delete ${module?.name || 'Module'}?`}
        subtitle="Review impact before deleting this module"
        icon={<AlertTriangle size={18} />}
        tone="rose"
        onClose={onClose}
        closeDisabled={isDeleting}
      />

      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar space-y-5">
        {loading ? (
          <PageLoader variant="compact" label="Checking records and connected items..." className="py-10" />
        ) : (
          <>
            {scanError && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 flex items-start gap-2.5">
                <ShieldAlert size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                  {scanError} Please double-check before proceeding.
                </div>
              </div>
            )}

            <section className="space-y-2.5 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
                  <Database size={14} className="text-zinc-500" />
                  Stored Records
                </h3>
                <span
                  className={cn(
                    'text-xs font-semibold px-2.5 py-0.5 rounded-full',
                    recordCount > 0
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                      : 'bg-zinc-200/70 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  )}
                >
                  {recordCount.toLocaleString()} {recordCount === 1 ? 'record' : 'records'}
                </span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {recordCount > 0 ? (
                  <>
                    Deleting this module will permanently remove{' '}
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      {recordCount.toLocaleString()} {recordCount === 1 ? 'record' : 'records'}
                    </span>
                    . The module definition is backed up to the Recycling Bin, but deleted records cannot be recovered.
                  </>
                ) : (
                  'This module currently has no stored records. Its definition will be moved to the Recycling Bin.'
                )}
              </p>
            </section>

            {nonRefDependencies.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
                    <Workflow size={14} className="text-zinc-500" />
                    Connected Items
                  </h3>
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {nonRefDependencies.length} affected
                  </span>
                </div>
                <div className="bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl p-2.5 space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar">
                  {nonRefDependencies.map((dep) => (
                    <div
                      key={`${dep.category}-${dep.id}`}
                      className="flex items-center justify-between px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-lg"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1.5 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-md shrink-0">
                          {getDependencyIcon(dep.type, dep.category)}
                        </div>
                        <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                          {dep.name}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0 ml-2">
                        {dep.category}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {referencingModules.length > 0 && (
              <section className="space-y-2.5 p-4 bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 rounded-xl">
                <h3 className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <Link size={14} />
                  Other Modules Linked Here
                </h3>
                <p className="text-xs text-amber-700 dark:text-amber-300/90 leading-relaxed">
                  These modules have relationship or lookup fields pointing to this module. Those links will stop working if you delete it:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {referencingModules.map((ref) => (
                    <span
                      key={`${ref.moduleId}:${ref.fieldId}`}
                      className="px-2.5 py-1 bg-white dark:bg-zinc-900 text-amber-800 dark:text-amber-300 text-xs font-medium rounded-lg border border-amber-200 dark:border-amber-500/30"
                    >
                      {ref.moduleName} ({ref.fieldLabel})
                    </span>
                  ))}
                </div>
              </section>
            )}

            {requiresTypedConfirmation && (
              <section className="space-y-2 pt-1">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Type <span className="font-semibold text-zinc-900 dark:text-white">{expectedName}</span> to confirm deletion
                </label>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={expectedName}
                  disabled={isDeleting}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
                />
              </section>
            )}
          </>
        )}
      </div>

      <AuroraModalFooter>
        <button
          type="button"
          onClick={onClose}
          disabled={isDeleting}
          className={AURORA_MODAL_CANCEL_BTN}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={loading || isDeleting || !isConfirmed}
          className={cn(
            AURORA_MODAL_DANGER_BTN,
            'disabled:opacity-45 disabled:cursor-not-allowed',
            isDeleting && 'animate-pulse'
          )}
        >
          <Trash2 size={14} />
          <span>{isDeleting ? 'Deleting...' : 'Delete Module'}</span>
        </button>
      </AuroraModalFooter>
    </AuroraModal>
  );
};
