import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { Button } from '../../UI/Primitives';

interface StudioAccessGuardProps {
  studioName?: string;
  requiredCapability?: string;
  children: React.ReactNode;
}

/**
 * Frontend access guard for Developer-licensed Studios (e.g. Role Studio, Roles Library).
 * Prevents non-Developer seats from landing on pages that only return 403 API errors.
 */
export const StudioAccessGuard: React.FC<StudioAccessGuardProps> = ({
  studioName = 'Role Studio',
  requiredCapability = 'view:settings',
  children,
}) => {
  const navigate = useNavigate();
  const { isSuperAdmin } = useAuth();
  const { user, isDevUser, capabilities, isLoading } = usePlatform();

  if (isLoading) return <>{children}</>;

  const hasCap =
    !requiredCapability ||
    capabilities.has('*:*') ||
    capabilities.has(requiredCapability) ||
    capabilities.has(`${requiredCapability.split(':')[0]}:*`) ||
    capabilities.has('platform:*');

  const isAdmin =
    isSuperAdmin ||
    Boolean((user as any)?.isSuperAdmin) ||
    ['admin', 'tenant_admin', 'owner'].includes(String((user as any)?.role || (user as any)?.roleId || '').toLowerCase());

  const allowed = isAdmin || (isDevUser && (hasCap || capabilities.size === 0));

  if (!allowed) {
    return (
      <div className="flex h-full min-h-[60vh] w-full items-center justify-center bg-zinc-50 dark:bg-zinc-950 p-6">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/25">
            <ShieldAlert size={22} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
              Developer Access Required
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Opening <strong>{studioName}</strong> requires a Developer licence seat and workspace settings permission. Contact your Workspace Admin to request access.
            </p>
          </div>
          <div className="pt-2 flex justify-center">
            <Button variant="secondary" onClick={() => navigate('/workspace')}>
              <ArrowLeft size={14} className="mr-1.5" />
              Back to Workspace
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
