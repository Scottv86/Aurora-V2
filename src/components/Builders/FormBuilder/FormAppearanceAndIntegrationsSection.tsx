import React, { useEffect, useState } from 'react';
import { Palette, Plug, Shield, Users, Workflow } from 'lucide-react';
import { API_BASE_URL } from '../../../config';
import { FormSettingsConfig } from '../../../lib/formFieldUtils';
import { FormSwitch } from './FormSwitch';

interface FormAppearanceAndIntegrationsSectionProps {
  settings: FormSettingsConfig;
  onUpdateSettings: (patch: Partial<FormSettingsConfig>) => void;
  fieldOptions: Array<{ id: string; label: string }>;
  tenantId: string;
  token?: string | null;
}

export const FormAppearanceAndIntegrationsSection: React.FC<FormAppearanceAndIntegrationsSectionProps> = ({
  settings,
  onUpdateSettings,
  fieldOptions,
  tenantId,
  token,
}) => {
  const [brandKits, setBrandKits] = useState<Array<{ id: string; name: string }>>([]);
  const [workflows, setWorkflows] = useState<Array<{ id: string; name: string }>>([]);
  const [connectors, setConnectors] = useState<Array<{ id: string; name: string; actions?: any[] }>>([]);

  useEffect(() => {
    if (!tenantId) return;
    const headers: Record<string, string> = {
      'x-tenant-id': tenantId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    Promise.all([
      fetch(`${API_BASE_URL}/api/brands`, { headers }).then((r): Promise<any[]> => (r.ok ? r.json() : Promise.resolve([]))).catch((): any[] => []),
      fetch(`${API_BASE_URL}/api/workflows`, { headers }).then((r): Promise<any[]> => (r.ok ? r.json() : Promise.resolve([]))).catch((): any[] => []),
      fetch(`${API_BASE_URL}/api/connectors`, { headers }).then((r): Promise<any[]> => (r.ok ? r.json() : Promise.resolve([]))).catch((): any[] => []),
    ]).then(([bks, wfs, conns]) => {
      if (Array.isArray(bks)) setBrandKits(bks);
      if (Array.isArray(wfs)) setWorkflows(wfs);
      if (Array.isArray(conns)) setConnectors(conns);
    });
  }, [tenantId, token]);

  const theme = settings.theme || {};
  const publicAccess = settings.publicAccess || {};
  const dirMap = settings.directoryMapping || {};
  const postSubmit = settings.postSubmit || {};
  const selectedConnector = connectors.find((c) => c.id === postSubmit.connectorId);

  return (
    <div className="space-y-4">
      {/* Appearance & Brand Kit */}
      <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Palette size={15} className="text-indigo-500" />
          <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">Appearance & Brand Kit</h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Brand Kit
            </label>
            <select
              value={settings.brandId || ''}
              onChange={(e) => onUpdateSettings({ brandId: e.target.value || undefined })}
              className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
            >
              <option value="">Default workspace styling</option>
              {brandKits.map((bk) => (
                <option key={bk.id} value={bk.id}>
                  {bk.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Display Style
            </label>
            <select
              value={settings.layoutMode || 'classic'}
              onChange={(e) => onUpdateSettings({ layoutMode: e.target.value as any })}
              className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
            >
              <option value="classic">Classic (all fields on page)</option>
              <option value="multistep">Multi-step wizard</option>
              <option value="conversational">Conversational (one question at a time)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Accent Colour
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={theme.accentColor || '#4f46e5'}
                onChange={(e) => onUpdateSettings({ theme: { ...theme, accentColor: e.target.value } })}
                className="h-9 w-11 rounded-lg border border-zinc-200 dark:border-zinc-800 cursor-pointer bg-transparent"
              />
              <input
                type="text"
                value={theme.accentColor || '#4f46e5'}
                onChange={(e) => onUpdateSettings({ theme: { ...theme, accentColor: e.target.value } })}
                className="flex-1 h-9 px-3 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Spacing Density
            </label>
            <select
              value={theme.density || 'standard'}
              onChange={(e) => onUpdateSettings({ theme: { ...theme, density: e.target.value as any } })}
              className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
            >
              <option value="compact">Compact</option>
              <option value="standard">Standard</option>
              <option value="spacious">Spacious</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <div className="flex items-center gap-2.5">
            <FormSwitch
              checked={theme.showProgressBar !== false}
              onChange={(v) => onUpdateSettings({ theme: { ...theme, showProgressBar: v } })}
              ariaLabel="Show progress bar"
            />
            <span className="text-xs text-zinc-700 dark:text-zinc-300">Show progress bar</span>
          </div>
          <div className="flex items-center gap-2.5">
            <FormSwitch
              checked={Boolean(theme.hideHeader)}
              onChange={(v) => onUpdateSettings({ theme: { ...theme, hideHeader: v } })}
              ariaLabel="Hide form header"
            />
            <span className="text-xs text-zinc-700 dark:text-zinc-300">Hide title header (for embeds)</span>
          </div>
        </div>
      </div>

      {/* People & Organisations Mapping */}
      {settings.upsertDirectoryParty && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Users size={15} className="text-indigo-500" />
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
              People & Organisations Field Mapping
            </h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Directory Record Type
              </label>
              <select
                value={dirMap.partyType || 'PERSON'}
                onChange={(e) =>
                  onUpdateSettings({ directoryMapping: { ...dirMap, partyType: e.target.value as any } })
                }
                className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
              >
                <option value="PERSON">Person</option>
                <option value="ORGANISATION">Organisation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Email Field (used to match existing contacts)
              </label>
              <select
                value={dirMap.emailFieldId || ''}
                onChange={(e) =>
                  onUpdateSettings({ directoryMapping: { ...dirMap, emailFieldId: e.target.value || undefined } })
                }
                className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
              >
                <option value="">Auto-detect email field</option>
                {fieldOptions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Name Field
              </label>
              <select
                value={dirMap.nameFieldId || ''}
                onChange={(e) =>
                  onUpdateSettings({ directoryMapping: { ...dirMap, nameFieldId: e.target.value || undefined } })
                }
                className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
              >
                <option value="">Auto-detect name field</option>
                {fieldOptions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Phone Field
              </label>
              <select
                value={dirMap.phoneFieldId || ''}
                onChange={(e) =>
                  onUpdateSettings({ directoryMapping: { ...dirMap, phoneFieldId: e.target.value || undefined } })
                }
                className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
              >
                <option value="">Auto-detect phone field</option>
                {fieldOptions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Workflows, Confirmation Email & Connectors */}
      <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Plug size={15} className="text-indigo-500" />
          <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Workflows, Confirmation Email & Connectors
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              <Workflow size={12} /> Trigger Workflow on Submit
            </label>
            <select
              value={postSubmit.workflowId || ''}
              onChange={(e) =>
                onUpdateSettings({ postSubmit: { ...postSubmit, workflowId: e.target.value || undefined } })
              }
              className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
            >
              <option value="">Use linked module's default workflow</option>
              {workflows.map((wf) => (
                <option key={wf.id} value={wf.id}>
                  {wf.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Run Connector Action on Submit
            </label>
            <select
              value={postSubmit.connectorId || ''}
              onChange={(e) =>
                onUpdateSettings({
                  postSubmit: { ...postSubmit, connectorId: e.target.value || undefined, connectorActionId: undefined },
                })
              }
              className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
            >
              <option value="">None</option>
              {connectors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {selectedConnector && Array.isArray(selectedConnector.actions) && selectedConnector.actions.length > 0 && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Connector Action
              </label>
              <select
                value={postSubmit.connectorActionId || ''}
                onChange={(e) =>
                  onUpdateSettings({
                    postSubmit: { ...postSubmit, connectorActionId: e.target.value || undefined },
                  })
                }
                className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
              >
                <option value="">Default connector endpoint</option>
                {selectedConnector.actions.map((act: any) => (
                  <option key={act.id} value={act.id}>
                    {act.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-zinc-900 dark:text-white">
                Send confirmation email to respondent
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Automatically emails a receipt with the reference number when an email field is filled.
              </div>
            </div>
            <FormSwitch
              checked={Boolean(postSubmit.sendConfirmationEmail)}
              onChange={(v) => onUpdateSettings({ postSubmit: { ...postSubmit, sendConfirmationEmail: v } })}
              ariaLabel="Send confirmation email to respondent"
            />
          </div>
          {postSubmit.sendConfirmationEmail && (
            <input
              type="text"
              value={postSubmit.confirmationSubject || ''}
              onChange={(e) =>
                onUpdateSettings({ postSubmit: { ...postSubmit, confirmationSubject: e.target.value } })
              }
              placeholder="Confirmation email subject (optional)"
              className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
            />
          )}
        </div>
      </div>

      {/* Public Access & Spam Protection */}
      <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <Shield size={15} className="text-indigo-500" />
          <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Public Access & Anti-Spam Protection
          </h4>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-zinc-900 dark:text-white">Allow public submissions</div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Required for external links and embedded forms.
              </div>
            </div>
            <FormSwitch
              checked={publicAccess.enabled !== false}
              onChange={(v) => onUpdateSettings({ publicAccess: { ...publicAccess, enabled: v } })}
              ariaLabel="Allow public submissions"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-zinc-900 dark:text-white">
                Bot & spam protection (Turnstile + Honeypot)
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Blocks automated spam submissions on public links.
              </div>
            </div>
            <FormSwitch
              checked={Boolean(publicAccess.enableCaptcha)}
              onChange={(v) => onUpdateSettings({ publicAccess: { ...publicAccess, enableCaptcha: v } })}
              ariaLabel="Enable bot and spam protection"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-zinc-900 dark:text-white">
                Allow applicants to track submission status
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Enables reference-number status lookup on the public portal.
              </div>
            </div>
            <FormSwitch
              checked={Boolean(publicAccess.allowStatusTracking)}
              onChange={(v) => onUpdateSettings({ publicAccess: { ...publicAccess, allowStatusTracking: v } })}
              ariaLabel="Allow applicants to track status"
            />
          </div>

          <div className="pt-1">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Submission rate limit (per IP per hour)
            </label>
            <input
              type="number"
              min={5}
              max={5000}
              value={publicAccess.rateLimitPerHour ?? 60}
              onChange={(e) =>
                onUpdateSettings({
                  publicAccess: { ...publicAccess, rateLimitPerHour: Number(e.target.value) || 60 },
                })
              }
              className="w-40 h-9 px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
