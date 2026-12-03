import { useState } from 'react';
import { Shield, Zap, Archive, Globe, ShieldCheck, Check } from 'lucide-react';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';

interface WorkspaceSettingsProps {
  tenant: any;
  onUpdate: (updates: any) => Promise<void>;
}

const COMPLIANCE_FRAMEWORK_OPTIONS = [
  {
    id: 'AU_PRIVACY_ACT',
    label: 'Australian Privacy Act (OAIC)',
    desc: 'Masks TFN, Medicare, ABN & personal details on non-admin roles; enforces public form consent.',
  },
  {
    id: 'GDPR',
    label: 'GDPR (EU)',
    desc: 'Masks personal data, requires explicit consent on external forms, disables non-admin bulk export.',
  },
  {
    id: 'SOC2_ISO27001',
    label: 'SOC 2 / ISO 27001',
    desc: 'Enforces least-privilege RBAC and approval guardrails on sensitive workflows.',
  },
  {
    id: 'GOV_LICENSING',
    label: 'Government & Licensing',
    desc: 'Verifies applicant identity capture and statutory assessment/review workflow stages.',
  },
  {
    id: 'FINANCIAL_PCI',
    label: 'Financial & PCI-DSS',
    desc: 'Masks bank/BSB/card/margin fields and caps non-admin monetary approval thresholds.',
  },
] as const;

export const WorkspaceSettings = ({ tenant, onUpdate }: WorkspaceSettingsProps) => {
  const existingCompliance = tenant?.workspaceSettings?.complianceProfile || {};
  const [settings, setSettings] = useState({
    defaultModuleVisibility: tenant?.workspaceSettings?.defaultModuleVisibility || 'private',
    autoCategorization: tenant?.workspaceSettings?.autoCategorization ?? true,
    archivingPolicyDays: tenant?.workspaceSettings?.archivingPolicyDays || 90,
  });
  const [complianceProfile, setComplianceProfile] = useState({
    frameworks: Array.isArray(existingCompliance.frameworks) ? (existingCompliance.frameworks as string[]) : [],
    approvalThresholdAmount: typeof existingCompliance.approvalThresholdAmount === 'number' ? existingCompliance.approvalThresholdAmount : 5000,
    retentionYears: typeof existingCompliance.retentionYears === 'number' ? existingCompliance.retentionYears : 7,
    requirePublicFormConsent: Boolean(existingCompliance.requirePublicFormConsent),
  });

  const toggleFramework = (id: string) => {
    setComplianceProfile((prev) => ({
      ...prev,
      frameworks: prev.frameworks.includes(id)
        ? prev.frameworks.filter((f) => f !== id)
        : [...prev.frameworks, id],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdate({
      workspaceSettings: {
        ...(tenant?.workspaceSettings || {}),
        ...settings,
        complianceProfile,
      },
    });
  };

  return (
    <form id="org-settings-form" onSubmit={handleSubmit} className="w-full space-y-5">
      <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-6')}>
        <ConfigureCardHeader
          icon={<Shield size={15} />}
          tone="indigo"
          title="Workspace Governance & Default Policies"
          description="Define global rules for how data, privacy, and auto-archiving are handled."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Default Module Privacy
            </label>
            <div className="relative">
              <Shield
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
              />
              <select
                value={settings.defaultModuleVisibility}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, defaultModuleVisibility: e.target.value as any }))
                }
                className={cn(CONFIGURE_SELECT, 'pl-9')}
              >
                <option value="private">Private (Invite Only)</option>
                <option value="public">Public (Organization-wide)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Auto-Archive Policy (Days)
            </label>
            <div className="relative">
              <Archive
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
              />
              <input
                type="number"
                value={settings.archivingPolicyDays}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, archivingPolicyDays: parseInt(e.target.value) }))
                }
                placeholder="90"
                className={cn(CONFIGURE_INPUT, 'pl-9')}
              />
            </div>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                <Zap size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                  Enhanced Auto-Categorization
                </p>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Automatically group and tag records using semantic intelligence.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoCategorization}
              onClick={() =>
                setSettings((prev) => ({ ...prev, autoCategorization: !prev.autoCategorization }))
              }
              className={cn(
                'h-5 w-9 rounded-full relative cursor-pointer transition-colors shrink-0',
                settings.autoCategorization ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-700'
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-2xs transition-all',
                  settings.autoCategorization ? 'right-0.5' : 'left-0.5'
                )}
              />
            </button>
          </div>

          <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Globe size={15} />
              </div>
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                  Global Workspace Enforcement
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Enabling these settings will apply to all existing and future modules.
                  Individual workspace owners may override visibility settings unless "Strict Enforcement" is set.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Compliance-as-Code Regulatory Profile */}
      <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-5')}>
        <ConfigureCardHeader
          icon={<ShieldCheck size={15} />}
          tone="emerald"
          title="Compliance-as-Code Profile"
          description="Active frameworks are automatically enforced by Solution Studio AI, Solution Audit, and Pre-Flight checks."
          actions={
            complianceProfile.frameworks.length > 0 ? (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-300 shrink-0">
                {complianceProfile.frameworks.length} active
              </span>
            ) : undefined
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {COMPLIANCE_FRAMEWORK_OPTIONS.map((fw) => {
            const selected = complianceProfile.frameworks.includes(fw.id);
            return (
              <button
                key={fw.id}
                type="button"
                onClick={() => toggleFramework(fw.id)}
                className={cn(
                  'p-3.5 rounded-lg border text-left transition-colors cursor-pointer flex items-start justify-between gap-3',
                  selected
                    ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-400/80 dark:border-indigo-500/50'
                    : 'bg-zinc-50/60 dark:bg-zinc-950/50 border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                )}
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-white">{fw.label}</div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">{fw.desc}</p>
                </div>
                <div
                  className={cn(
                    'w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors',
                    selected
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700'
                  )}
                >
                  {selected && <Check size={11} />}
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Default Approval Threshold ($)
            </label>
            <input
              type="number"
              value={complianceProfile.approvalThresholdAmount}
              onChange={(e) =>
                setComplianceProfile((prev) => ({
                  ...prev,
                  approvalThresholdAmount: Math.max(0, parseInt(e.target.value) || 0),
                }))
              }
              placeholder="5000"
              className={CONFIGURE_INPUT}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Record Retention Target (Years)
            </label>
            <input
              type="number"
              value={complianceProfile.retentionYears}
              onChange={(e) =>
                setComplianceProfile((prev) => ({
                  ...prev,
                  retentionYears: Math.max(1, parseInt(e.target.value) || 7),
                }))
              }
              placeholder="7"
              className={CONFIGURE_INPUT}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-4 border-t border-zinc-200/80 dark:border-zinc-800">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-zinc-900 dark:text-white">
              Require Privacy Consent on External Forms
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Automatically flags and adds a required consent checkbox to public and portal intake forms.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={complianceProfile.requirePublicFormConsent}
            onClick={() =>
              setComplianceProfile((prev) => ({
                ...prev,
                requirePublicFormConsent: !prev.requirePublicFormConsent,
              }))
            }
            className={cn(
              'h-5 w-9 rounded-full relative cursor-pointer transition-colors shrink-0',
              complianceProfile.requirePublicFormConsent
                ? 'bg-indigo-600'
                : 'bg-zinc-300 dark:bg-zinc-700'
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-2xs transition-all',
                complianceProfile.requirePublicFormConsent ? 'right-0.5' : 'left-0.5'
              )}
            />
          </button>
        </div>
      </div>
    </form>
  );
};
