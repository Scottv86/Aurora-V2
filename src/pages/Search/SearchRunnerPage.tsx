import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { SearchRenderer } from '../../components/Search/SearchRenderer';
import { SearchBuilder } from '../../components/Builders/SearchBuilder/SearchBuilder';
import { Button } from '../../components/UI/Primitives';
import { fetchSavedSearch } from '../../services/searchService';
import { SavedSearchEntity } from '../../types/searchBuilder';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { cn } from '../../lib/utils';

export const SearchRunnerPage: React.FC = () => {
  const { searchId, slug } = useParams<{ searchId?: string; slug?: string }>();
  const targetId = searchId || slug;
  const navigate = useNavigate();

  const { tenant, user, setBreadcrumbOverride, isBuilderFullscreen } = usePlatform();
  const { session } = useAuth();
  const token =
    (import.meta as any).env.VITE_DEV_TOKEN ||
    session?.access_token ||
    localStorage.getItem('aurora_token') ||
    '';
  const tenantId = tenant?.id || '';

  const isAdmin = useMemo(() => {
    const u: any = user;
    if (!u) return false;
    if (u.isSuperAdmin || u.isTenantAdmin) return true;
    const role = String(u.roleId || u.role || '').toLowerCase();
    return role === 'admin' || role === 'tenant admin' || role === 'owner';
  }, [user]);

  const [searchDef, setSearchDef] = useState<SavedSearchEntity | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);

  const loadDefinition = async () => {
    if (!targetId || !tenantId) return;
    setLoadError(null);
    try {
      const def = await fetchSavedSearch(targetId, tenantId, token);
      setSearchDef(def);
      if (def?.name && setBreadcrumbOverride) {
        setBreadcrumbOverride(targetId, def.name);
      }
    } catch (err: any) {
      console.error('Failed to load search:', err);
      setLoadError(err.message || 'Unable to load this search.');
    }
  };

  useEffect(() => {
    loadDefinition();
  }, [targetId, tenantId, token]);

  // Listen for "Configure" button in global PlatformShell breadcrumb row
  useEffect(() => {
    const handleOpenStudio = () => {
      if (isAdmin && searchDef) {
        setIsBuilderOpen(true);
      }
    };
    window.addEventListener('aurora:open-search-studio', handleOpenStudio);
    return () => window.removeEventListener('aurora:open-search-studio', handleOpenStudio);
  }, [isAdmin, searchDef]);

  return (
    <div
      className={cn(
        'flex flex-col w-full bg-zinc-50/50 dark:bg-zinc-950/50 overflow-hidden relative transition-all duration-300 font-sans',
        isBuilderFullscreen ? 'h-screen' : 'h-[calc(100vh-4rem)]'
      )}
    >
      {/* Main Search View (single unified card; Configure lives in the global breadcrumb row) */}
      <div
        className={cn(
          'flex-1 p-5 lg:p-6',
          searchDef?.searchConfig?.stickyFooter
            ? 'overflow-hidden'
            : 'overflow-y-auto custom-scrollbar'
        )}
      >
        {loadError ? (
          <div className="max-w-md mx-auto mt-16 p-6 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-3">
            <AlertTriangle size={24} className="mx-auto text-rose-500" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Unable to open search
            </h3>
            <p className="text-xs text-zinc-500">{loadError}</p>
            <Button size="sm" variant="secondary" onClick={() => navigate('/workspace/searches')}>
              Back to Searches
            </Button>
          </div>
        ) : (
          <SearchRenderer
            searchId={targetId}
            initialSearch={searchDef}
            title={searchDef?.name}
            displayMode="full"
            className={searchDef?.searchConfig?.stickyFooter ? 'h-full' : ''}
          />
        )}
      </div>

      {/* In-Context Studio Builder (opened from global breadcrumb Configure button) */}
      {isBuilderOpen && (
        <SearchBuilder
          initialSearch={searchDef}
          onClose={() => setIsBuilderOpen(false)}
          onSaveSuccess={(saved) => {
            setSearchDef(saved);
            setIsBuilderOpen(false);
          }}
        />
      )}
    </div>
  );
};
