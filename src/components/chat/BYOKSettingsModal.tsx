import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../UI/AuroraModal';

export interface BYOKSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
}

export const BYOKSettingsModal: React.FC<BYOKSettingsModalProps> = ({ isOpen, onClose, tenantId }) => {
  const [provider, setProvider] = useState('openai');
  const [keyAlias, setKeyAlias] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey) {
      toast.error('API Key is required');
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch('/api/antigravity/keys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId
        },
        body: JSON.stringify({
          provider,
          alias: keyAlias || `${provider.toUpperCase()} Key`,
          apiKey,
          isDefault: true
        })
      });

      if (!response.ok) {
        throw new Error('Failed to save API Key to Vault');
      }

      toast.success('Key encrypted and saved securely to Supabase Vault');
      setApiKey('');
      setKeyAlias('');
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Error saving key');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AuroraModal isOpen={isOpen} onClose={onClose} className="max-w-md">
      <AuroraModalHeader
        title="BYOK Key Vault"
        subtitle="Encrypted at rest with Supabase Vault (pgsodium)"
        icon={<ShieldCheck size={18} />}
        tone="indigo"
        onClose={onClose}
      />

      <form id="byok-settings-form" onSubmit={handleSaveKey} className="p-6 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Provider</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="openai">OpenAI (GPT-4o, o3-mini)</option>
            <option value="anthropic">Anthropic Claude (3.5 Sonnet)</option>
            <option value="google">Google Gemini (3.5 Flash / Pro)</option>
            <option value="groq">Groq (Llama 3.3)</option>
            <option value="openrouter">OpenRouter (Multi-Model Gateway)</option>
            <option value="ollama">Ollama / Custom Endpoint</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Key Alias Name</label>
          <input
            type="text"
            placeholder="e.g. Production OpenAI Key"
            value={keyAlias}
            onChange={(e) => setKeyAlias(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">API Key Secret</label>
          <input
            type="password"
            placeholder="sk-proj-..."
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-200 font-mono focus:outline-none focus:border-indigo-500"
          />
        </div>
      </form>

      <AuroraModalFooter>
        <button
          type="button"
          onClick={onClose}
          className={AURORA_MODAL_CANCEL_BTN}
        >
          Cancel
        </button>
        <button
          type="submit"
          form="byok-settings-form"
          disabled={isSaving}
          className={AURORA_MODAL_PRIMARY_BTN}
        >
          {isSaving ? 'Encrypting & Saving...' : 'Save to Vault'}
        </button>
      </AuroraModalFooter>
    </AuroraModal>
  );
};
