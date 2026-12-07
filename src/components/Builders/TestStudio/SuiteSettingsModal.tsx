import React, { useState } from 'react';
import { X, Save } from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
} from '../../Settings/ConfigurePrimitives';
import type { TestAuthProfile, TestSuite, TestTargetType } from '../../../types/testing';

interface SuiteSettingsModalProps {
  suite: TestSuite;
  authProfiles: TestAuthProfile[];
  solutions: Array<{ id: string; name: string; category: string }>;
  onClose: () => void;
  onSave: (updates: Partial<TestSuite>) => Promise<void>;
}

export const SuiteSettingsModal: React.FC<SuiteSettingsModalProps> = ({
  suite,
  authProfiles,
  solutions,
  onClose,
  onSave,
}) => {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(suite.name);
  const [description, setDescription] = useState(suite.description || '');
  const [category, setCategory] = useState(suite.category || 'General');
  const [targetType, setTargetType] = useState<TestTargetType>(suite.targetType);
  const [baseUrl, setBaseUrl] = useState(suite.baseUrl || '');
  const [authProfileId, setAuthProfileId] = useState(suite.authProfileId || '');
  const [solutionId, setSolutionId] = useState(suite.solutionId || '');
  const [scheduleCron, setScheduleCron] = useState(suite.scheduleCron || '');
  const [isDeployGate, setIsDeployGate] = useState(suite.isDeployGate);
  const [prodSafe, setProdSafe] = useState(suite.prodSafe);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim() || null,
        category: category.trim() || 'General',
        targetType,
        baseUrl: targetType === 'EXTERNAL_URL' ? baseUrl.trim() : null,
        authProfileId: authProfileId || null,
        solutionId: solutionId || null,
        scheduleCron: scheduleCron.trim() || null,
        isDeployGate,
        prodSafe,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Suite Configuration</h3>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-zinc-700 cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Suite Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className={CONFIGURE_INPUT} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Target Type</label>
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as TestTargetType)}
                className={CONFIGURE_INPUT}
              >
                <option value="AURORA_APP">Aurora App / Portal</option>
                <option value="EXTERNAL_URL">External Website</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Category</label>
              <input value={category} onChange={(e) => setCategory(e.target.value)} className={CONFIGURE_INPUT} />
            </div>
          </div>

          {targetType === 'EXTERNAL_URL' && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Base URL (SSRF-guarded)</label>
              <input
                required
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://example.com"
                className={CONFIGURE_INPUT}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Linked Auth Profile</label>
              <select
                value={authProfileId}
                onChange={(e) => setAuthProfileId(e.target.value)}
                className={CONFIGURE_INPUT}
              >
                <option value="">None (Active Session)</option>
                {authProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.authType})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Linked Solution</label>
              <select
                value={solutionId}
                onChange={(e) => setSolutionId(e.target.value)}
                className={CONFIGURE_INPUT}
              >
                <option value="">Standalone Suite</option>
                {solutions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Schedule Cron (optional, e.g. <code className="font-mono">0 2 * * *</code>)
            </label>
            <input
              value={scheduleCron}
              onChange={(e) => setScheduleCron(e.target.value)}
              placeholder="Leave blank for manual / deploy-gate triggers only"
              className={cn(CONFIGURE_INPUT, 'font-mono text-xs')}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Description</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={CONFIGURE_INPUT} />
          </div>

          <div className="flex items-center gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={isDeployGate} onChange={(e) => setIsDeployGate(e.target.checked)} />
              <span>Solution Deploy Gate</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={prodSafe} onChange={(e) => setProdSafe(e.target.checked)} />
              <span>PROD Safe (read-only)</span>
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={CONFIGURE_SECONDARY_BTN}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5')}>
            <Save size={13} />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
