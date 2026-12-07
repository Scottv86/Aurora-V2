import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Settings2, BarChart2, AlertTriangle } from 'lucide-react';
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
  const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || localStorage.getItem('aurora_token') || '';
  const tenantId = tenant?.id || '';

  const isAdmin = useMemo(() => {
    const u: any = user;
    if (!u) return false;
    if (u.isSuperAdmin || u.isTenantAdmin) return true;
    const role = String(u.roleId || u.role || '').toLowerCase();
    return role === 'admin' || role === 'tenant admin' || role === 'owner';
  }, [user]);

  const [searchDef, setSearchDef] = useState<SavedSearchEntity | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);

  const loadDefinition = async () => {
    if (!targetId || !tenantId) return;
    setLoading(true);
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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDefinition();
  }, [targetId, tenantId, token]);

  return (
    <div className={cn(
      "flex flex-col w-full bg-zinc-50/50 dark:bg-zinc-950/50 overflow-hidden relative transition-all duration-300 font-sans",
      isBuilderFullscreen ? "h-screen" : "h-[calc(100vh-4rem)]"
    )}>
      {/* Top Header Bar */}
      <div className="px-6 py-3 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/workspace/searches')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold border border-zinc-200 dark:border-zinc-800 transition-colors"
            title="Back to Searches Directory"
          >
            <ArrowLeft size={14} />
            <span>Searches</span>
          </button>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                {searchDef?.name || (loading ? 'Loading search...' : 'Search View')}
              </h2>
              {searchDef?.category && (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-md">
                  {searchDef.category}
                </span>
              )}
            </div>
            {searchDef?.description && (
              <p className="text-xs text-zinc-400 mt-0.5 truncate max-w-xl">{searchDef.description}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {searchDef && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const searchName = searchDef.name || 'Search Report';
                const sql = searchDef.sql || `SELECT id, module_id, status, data, created_at FROM records WHERE tenant_id = :tenantId LIMIT 100;`;
                navigate('/workspace/settings/platform-modules/report-management?mode=builder', {
                  state: {
                    fromSearch: true,
                    sql,
                    searchName,
                    reportTitle: `${searchName} Report`
                  }
                });
              }}
              className="gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
              title="Create a Report from this search"
            >
              <BarChart2 size={13} />
              <span>Export to Report</span>
            </Button>
          )}

          {isAdmin && searchDef && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setIsBuilderOpen(true)}
              className="gap-1.5 text-xs text-zinc-700 dark:text-zinc-300"
              title="Edit search in Search Studio"
            >
              <Settings2 size={13} />
              <span>Configure</span>
            </Button>
          )}
        </div>
      </div>

      {/* Main Search View */}
      <div className="flex-1 overflow-hidden p-6">
        {loadError ? (
          <div className="max-w-md mx-auto mt-16 p-6 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-3">
            <AlertTriangle size={24} className="mx-auto text-rose-500" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Unable to open search</h3>
            <p className="text-xs text-zinc-500">{loadError}</p>
            <Button size="sm" variant="secondary" onClick={() => navigate('/workspace/searches')}>
              Back to Searches
            </Button>
          </div>
        ) : (
          <SearchRenderer
            searchId={targetId}
            initialSearch={searchDef}
            displayMode="full"
            className="h-full"
          />
        )}
      </div>

      {/* In-Context Studio Builder */}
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
