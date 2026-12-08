import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { API_BASE_URL } from '../../config';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';

interface RuleGuardPickerProps {
  value?: string;
  onChange: (rulesetId: string) => void;
  label?: string;
  helperText?: string;
}

export const RuleGuardPicker: React.FC<RuleGuardPickerProps> = ({
  value = '',
  onChange,
  label = 'Require Rule to Pass',
  helperText = 'Optional rule from Rules Studio that must pass before continuing.',
}) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [rules, setRules] = useState<Array<{ id: string; name: string; scope?: string; moduleName?: string }>>([]);

  useEffect(() => {
    if (!tenant?.id) return;
    fetch(`${API_BASE_URL}/api/validations?status=ACTIVE`, {
      headers: {
        'x-tenant-id': tenant.id,
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
    })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((data) => {
        if (Array.isArray(data)) {
          setRules(
            data.map((item: any) => ({
              id: item.id,
              name: item.name,
              scope: item.scope,
              moduleName: item.moduleName,
            }))
          );
        }
      })
      .catch(() => {});
  }, [tenant?.id, session?.access_token]);

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
        <ShieldCheck size={13} className="text-indigo-500" />
        <span>{label}</span>
      </label>
      <select
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
      >
        <option value="">None (No rule guard)</option>
        {rules.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name} {r.scope === 'GLOBAL' ? '(Global)' : r.moduleName ? `(${r.moduleName})` : ''}
          </option>
        ))}
      </select>
      {helperText && (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">{helperText}</p>
      )}
    </div>
  );
};
