import { useState, useEffect } from 'react';
import { usePlatform } from '../../../hooks/usePlatform';
import {
  Database,
  Cloud,
  Lock,
  Shield,
  Server,
  FileCheck,
  AlertTriangle,
  Save,
  Check,
} from 'lucide-react';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_SELECT,
  CONFIGURE_PRIMARY_BTN,
  ConfigureCardHeader,
} from '../../../components/Settings/ConfigurePrimitives';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';

const STORAGE_PROVIDERS: Array<{
  id: 's3' | 'gcp' | 'azure' | 'local';
  name: string;
  subtitle: string;
  icon: typeof Cloud;
}> = [
  { id: 's3', name: 'Amazon S3', subtitle: 'AWS object storage', icon: Cloud },
  { id: 'gcp', name: 'Google Storage', subtitle: 'GCP archival buckets', icon: Server },
  { id: 'azure', name: 'Azure Blob', subtitle: 'Microsoft cloud blobs', icon: Database },
  { id: 'local', name: 'Local Volume', subtitle: 'On-premise disk target', icon: FileCheck },
];

export const RecordsManagementSettings = () => {
  const { tenant, updateTenant } = usePlatform();
  const [retentionYears, setRetentionYears] = useState('7');
  const [storageProvider, setStorageProvider] = useState<'local' | 's3' | 'gcp' | 'azure'>('s3');
  const [enableWorm, setEnableWorm] = useState(true);
  const [auditLevel, setAuditLevel] = useState<'metadata' | 'full'>('full');
  const [hashAlgo, setHashAlgo] = useState('sha256');
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('policy');

  useEffect(() => {
    const rm = (tenant?.workspaceSettings as any)?.recordsManagement;
    if (rm) {
      if (rm.retentionYears) setRetentionYears(String(rm.retentionYears));
      if (rm.storageProvider) setStorageProvider(rm.storageProvider);
      if (rm.enableWorm !== undefined) setEnableWorm(Boolean(rm.enableWorm));
      if (rm.auditLevel) setAuditLevel(rm.auditLevel);
      if (rm.hashAlgo) setHashAlgo(rm.hashAlgo);
    }
  }, [tenant?.workspaceSettings]);

  const subNavItems: SettingsSubNavItem[] = [
    { id: 'policy', label: 'Retention policy', icon: Shield, description: 'Compliance & hold schedules' },
    { id: 'storage', label: 'Storage provider', icon: Cloud, description: 'S3/Azure/Local targets' },
    { id: 'security', label: 'WORM & auditing', icon: Lock, description: 'Cryptographic immutability' },
  ];

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateTenant({
        workspaceSettings: {
          ...(tenant?.workspaceSettings as object || {}),
          recordsManagement: {
            retentionYears,
            storageProvider,
            enableWorm,
            auditLevel,
            hashAlgo,
          },
        },
      });
      toast.success('Records Management configuration saved to database.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsSubNavLayout
      title="Records Management"
      description="Retention rules, immutable storage targets, and cryptographic auditing compliance."
      icon={Database}
      items={subNavItems}
      activeId={activeTab}
      onTabChange={setActiveTab}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className={CONFIGURE_PRIMARY_BTN}
          >
            {saving ? (
              'Saving...'
            ) : (
              <>
                <Save size={14} /> Save settings
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="w-full space-y-5 text-left">
        {/* Compliance Engine Info Banner */}
        <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-500/20 border border-indigo-200/70 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <AlertTriangle size={16} />
          </div>
          <div className="space-y-0.5 min-w-0">
            <h4 className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
              Compliance & archival storage engine
            </h4>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Configure automated retention policies and immutable ledger settings for generated reports, document attachments, and system logs.
            </p>
          </div>
        </div>

        {/* Section 1: Retention Schedules */}
        {activeTab === 'policy' && (
          <div className={cn(CONFIGURE_CARD, 'p-6 space-y-5')}>
            <ConfigureCardHeader
              icon={<Shield size={16} />}
              tone="blue"
              title="Retention & purge schedule"
              description="Define maximum storage lifespan before records are flagged for disposition."
              className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                  Default retention period
                </label>
                <select
                  value={retentionYears}
                  onChange={(e) => setRetentionYears(e.target.value)}
                  className={cn(CONFIGURE_SELECT, 'tabular-nums')}
                >
                  <option value="1">1 Year (Basic operational logs)</option>
                  <option value="3">3 Years (Financial transactions)</option>
                  <option value="7">7 Years (Standard legal compliance)</option>
                  <option value="10">10 Years (Extended statutory audit)</option>
                  <option value="indefinite">Indefinite (Legal hold / No auto-purge)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                  Cryptographic hash standard
                </label>
                <select
                  value={hashAlgo}
                  onChange={(e) => setHashAlgo(e.target.value)}
                  className={CONFIGURE_SELECT}
                >
                  <option value="sha256">SHA-256 (FIPS 180-4 standard)</option>
                  <option value="sha512">SHA-512 (High security requirement)</option>
                  <option value="blake3">BLAKE3 (High speed verification)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Section 2: Storage Target */}
        {activeTab === 'storage' && (
          <div className={cn(CONFIGURE_CARD, 'p-6 space-y-5')}>
            <ConfigureCardHeader
              icon={<Cloud size={16} />}
              tone="indigo"
              title="Primary document storage provider"
              description="Select where document blobs, PDF reports, and export bundles are persisted."
              className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {STORAGE_PROVIDERS.map((provider) => {
                const Icon = provider.icon;
                const isSelected = storageProvider === provider.id;
                return (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() => setStorageProvider(provider.id)}
                    className={cn(
                      'p-4 rounded-xl border text-left transition-colors flex flex-col justify-between gap-3 cursor-pointer',
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                        : 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/50 text-zinc-700 dark:text-zinc-300'
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div
                        className={cn(
                          'w-8 h-8 rounded-lg border flex items-center justify-center',
                          isSelected
                            ? 'bg-indigo-100 dark:bg-indigo-500/20 border-indigo-200/80 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400'
                            : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200/80 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                        )}
                      >
                        <Icon size={16} />
                      </div>
                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                          <Check size={12} />
                        </span>
                      )}
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-white block">
                        {provider.name}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                        {provider.subtitle}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Section 3: WORM Immutability */}
        {activeTab === 'security' && (
          <div className={cn(CONFIGURE_CARD, 'p-6 space-y-5')}>
            <ConfigureCardHeader
              icon={<Lock size={16} />}
              tone="emerald"
              title="Immutability & cryptographic controls"
              description="Enforce Write-Once-Read-Many (WORM) storage protection to prevent deletion."
              className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
            />

            {/* WORM Toggle Row */}
            <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
              <div className="space-y-0.5 min-w-0">
                <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                  Enable WORM object lock
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Objects cannot be overwritten or deleted until the retention period expires.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enableWorm}
                aria-label="Enable WORM object lock"
                onClick={() => setEnableWorm(!enableWorm)}
                className={cn(
                  'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/30',
                  enableWorm ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-700'
                )}
              >
                <span
                  className={cn(
                    'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
                    enableWorm ? 'translate-x-4.5' : 'translate-x-1'
                  )}
                />
              </button>
            </div>

            {/* Audit Trail Depth */}
            <div className="space-y-2.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Audit trail logging depth
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  className={cn(
                    'p-4 rounded-xl border cursor-pointer transition-colors flex items-start gap-3',
                    auditLevel === 'metadata'
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10'
                      : 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700'
                  )}
                >
                  <input
                    type="radio"
                    name="audit-level"
                    checked={auditLevel === 'metadata'}
                    onChange={() => setAuditLevel('metadata')}
                    className="mt-0.5 accent-indigo-600 cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
                      Metadata only
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block leading-relaxed">
                      Track user timestamps, actions, and record IDs without storing delta blobs.
                    </span>
                  </div>
                </label>

                <label
                  className={cn(
                    'p-4 rounded-xl border cursor-pointer transition-colors flex items-start gap-3',
                    auditLevel === 'full'
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10'
                      : 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700'
                  )}
                >
                  <input
                    type="radio"
                    name="audit-level"
                    checked={auditLevel === 'full'}
                    onChange={() => setAuditLevel('full')}
                    className="mt-0.5 accent-indigo-600 cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
                      Full record diff auditing
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block leading-relaxed">
                      Keep complete cryptographic hash signatures and metadata logs for trace compliance auditing.
                    </span>
                  </div>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </SettingsSubNavLayout>
  );
};
