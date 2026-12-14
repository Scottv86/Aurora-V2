import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../../config';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';

interface ConnectorActionConfigFormProps {
  config: Record<string, any>;
  onChange: (nextConfig: Record<string, any>) => void;
}

export const ConnectorActionConfigForm: React.FC<ConnectorActionConfigFormProps> = ({
  config,
  onChange,
}) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;

  const [connectors, setConnectors] = useState<any[]>([]);
  const [payloadText, setPayloadText] = useState<string>(() =>
    config.payload && Object.keys(config.payload).length > 0
      ? JSON.stringify(config.payload, null, 2)
      : '{\n  "query": "{{title}}"\n}'
  );
  const [mappingText, setMappingText] = useState<string>(() =>
    config.outputMappings && Object.keys(config.outputMappings).length > 0
      ? JSON.stringify(config.outputMappings, null, 2)
      : ''
  );

  useEffect(() => {
    if (!tenant?.id) return;
    let mounted = true;
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/connectors`, {
          headers: {
            'x-tenant-id': tenant.id,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (res.ok && mounted) {
          const data = await res.json();
          const activeIds = new Set(
            (data.active || []).filter((a: any) => a.isActive).map((a: any) => a.connectorId)
          );
          const list = (data.registry || []).map((c: any) => ({
            ...c,
            isActive: activeIds.has(c.id),
          }));
          setConnectors(list);
        }
      } catch {}
    })();
    return () => {
      mounted = false;
    };
  }, [tenant?.id, token]);

  const selectedConnector = connectors.find((c) => c.id === config.connectorId);
  const actions: any[] = selectedConnector?.config?.actions || [];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-zinc-500">Integration Connector</label>
          <select
            value={config.connectorId || ''}
            onChange={(e) => {
              const id = e.target.value;
              const match = connectors.find((c) => c.id === id);
              onChange({
                ...config,
                connectorId: id,
                connectorName: match?.name || '',
                actionId: match?.config?.actions?.[0]?.id || '',
              });
            }}
            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-900 dark:text-white"
          >
            <option value="">Select a connector...</option>
            {connectors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.isActive ? '(Active)' : '(Inactive)'}
              </option>
            ))}
          </select>
        </div>

        {actions.length > 0 ? (
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500">Operation</label>
            <select
              value={config.actionId || ''}
              onChange={(e) => onChange({ ...config, actionId: e.target.value })}
              className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-900 dark:text-white"
            >
              {actions.map((a) => (
                <option key={a.id} value={a.id}>
                  [{a.method}] {a.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500">Output Variable (optional)</label>
            <input
              type="text"
              value={config.outputVariable || ''}
              onChange={(e) => onChange({ ...config, outputVariable: e.target.value })}
              placeholder="e.g. apiResult"
              className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-white"
            />
          </div>
        )}
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-medium text-zinc-500">
          Request Payload (JSON — supports <code className="font-mono">{'{{fieldName}}'}</code> tokens)
        </label>
        <textarea
          rows={3}
          value={payloadText}
          onChange={(e) => {
            setPayloadText(e.target.value);
            try {
              const parsed = JSON.parse(e.target.value || '{}');
              onChange({ ...config, payload: parsed });
            } catch {}
          }}
          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2 text-xs font-mono text-zinc-900 dark:text-white"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-medium text-zinc-500">
          Write Response to Record Fields (optional JSON: <code className="font-mono">{'{"apiKey": "recordField"}'}</code>)
        </label>
        <textarea
          rows={2}
          value={mappingText}
          onChange={(e) => {
            setMappingText(e.target.value);
            if (!e.target.value.trim()) {
              onChange({ ...config, outputMappings: {} });
              return;
            }
            try {
              const parsed = JSON.parse(e.target.value);
              onChange({ ...config, outputMappings: parsed });
            } catch {}
          }}
          placeholder='{"status": "external_status"}'
          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2 text-xs font-mono text-zinc-900 dark:text-white"
        />
      </div>
    </div>
  );
};
