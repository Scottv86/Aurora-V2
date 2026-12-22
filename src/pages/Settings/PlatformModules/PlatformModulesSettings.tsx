import React, { useState, useEffect } from 'react';
import {
  Outlet,
  useNavigate,
  useLocation } from 'react-router-dom';
import * as Icons from 'lucide-react';
import { Trash2,
  Plus,
  Search,
  X,
  Copy,
} from 'lucide-react';

import { PageHeader } from '../../../components/UI/PageHeader';
import { Button, AuroraSpinner } from '../../../components/UI/Primitives';
import { PLATFORM_MODULES } from '../../../config/platformModules';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { toast } from 'sonner';
import { useNewModuleModal } from '../../../context/NewModuleModalContext';
import { cn } from '../../../lib/utils';
import { DeleteModuleModal } from '../../../components/DeleteModuleModal';
import { TrashService } from '../../../services/trashService';
import { DATA_API_URL } from '../../../config';
import { EmptyState } from '../../../components/UI/EmptyState';
import { StudioAccessGuard } from '../../../components/Builders/Common/StudioAccessGuard';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../../components/Builders/Common/BuilderLibraryCard';

export const PlatformModulesSettings = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { openNewModuleModal } = useNewModuleModal();
  const { tenant, modules, refreshModules, isLoading } = usePlatform();
  const { session } = useAuth();
  
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const handleDuplicateModule = async (e: React.MouseEvent, mod: any) => {
    e.stopPropagation();
    if (!tenant?.id || mod.isTemplate) return;
    setDuplicatingId(mod.id);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${DATA_API_URL}/modules/${encodeURIComponent(mod.id)}/duplicate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id,
        },
        body: JSON.stringify({ name: `${mod.name} (Copy)` }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not duplicate module');
      }
      await refreshModules();
      toast.success(`Duplicated "${mod.name}"`);
    } catch (error: any) {
      toast.error(error?.message || `Failed to duplicate ${mod.name}`);
    } finally {
      setDuplicatingId(null);
    }
  };

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    if (searchParams.get('newModule') === 'true') {
      openNewModuleModal();
    }
  }, [location.search, openNewModuleModal]);

  const isIndex = location.pathname === '/workspace/settings/platform-modules' || location.pathname === '/workspace/settings/platform-modules/';

  const [activeTab, setActiveTab] = useState<'all' | 'custom' | 'system'>('all');

  // Filter out any custom database modules that represent system-level services (like Work Distribution or People & Organisations)
  const displayCustomModules = modules.filter((mod: any) => {
    if (mod.type === 'PAGE') return false;
    const isPlatform = PLATFORM_MODULES.some(pm => pm.id === mod.id || pm.id === mod.templateId || pm.name === mod.name || pm.slug === mod.templateId);
    if (activeTab === 'custom' && isPlatform) return false;
    if (activeTab === 'system' && !isPlatform) return false;
    if (mod.isGlobal || mod.isIntakeTriage || mod.config?.isIntakeTriage) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return mod.name?.toLowerCase().includes(q) || mod.description?.toLowerCase().includes(q);
    }
    return true;
  });

  const [moduleToDelete, setModuleToDelete] = useState<any | null>(null);

  const handleDeleteClick = (e: React.MouseEvent, mod: any) => {
    e.stopPropagation();
    if (!tenant?.id || mod.isTemplate) return;
    setModuleToDelete(mod);
  };

  const confirmDeleteModule = async () => {
    if (!moduleToDelete || !tenant?.id) return;
    const mod = moduleToDelete;
    setDeletingId(mod.id);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      
      await TrashService.softDelete({
        tenantId: tenant.id,
        token,
        itemType: 'MODULE',
        itemId: mod.id,
        title: mod.name,
        subtitle: mod.description || `Module: ${mod.name}`,
        payload: mod
      });

      const response = await fetch(`${DATA_API_URL}/modules/${encodeURIComponent(mod.id)}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        }
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to delete module');
      }

      await refreshModules();
      toast.success(`${mod.name} moved to Recycling Bin`);
    } catch (error: any) {
      toast.error(error.message || `Failed to delete ${mod.name}`);
    } finally {
      setDeletingId(null);
      setModuleToDelete(null);
    }
  };

  return (
    <div className={cn(
      "flex flex-col w-full relative min-h-0 transition-all duration-200",
      isIndex ? "min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50" : "h-full flex-1 min-h-0 flex flex-col"
    )}>
      {isIndex ? (
        <StudioAccessGuard studioName="Module Studio" requiredCapability="manage:modules">
          <PageHeader 
            title="Modules"
            description="Build, manage, and extend tenant-specific custom data structures, data models, and schemas."

            actions={
              <Button
                onClick={() => openNewModuleModal()}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Plus size={16} />
                <span>Create</span>
              </Button>
            }
          />

          <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
            {/* Compact Search & Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
                <input
                  type="text"
                  placeholder="Search modules..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'custom', label: 'Custom' },
                  { id: 'system', label: 'System' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            {isLoading ? (
              <BuilderLibraryLoader icon={Icons.Layers} label="Loading modules..." />
            ) : displayCustomModules.length === 0 ? (
              <EmptyState
                icon={Icons.Layers}
                title="No custom modules found"
                description="Build, manage, and extend tenant-specific custom data structures, data models, and schemas."
                action={{
                  label: "Create",
                  onClick: () => openNewModuleModal()
                }}
              />
            ) : (
              <BuilderLibraryGrid>
                {displayCustomModules.map((mod: any) => {
                  const IconComponent = (Icons as any)[mod.iconName] || (Icons as any)[mod.icon] || Icons.Layers;
                  const isPlatform = PLATFORM_MODULES.some(pm => pm.id === mod.id || pm.id === mod.templateId || pm.name === mod.name || pm.slug === mod.templateId);
                  const fieldCount = Array.isArray(mod.fields) ? mod.fields.length : null;

                  return (
                    <BuilderLibraryCard
                      key={mod.id}
                      onClick={() => navigate(`/workspace/settings/builder/${mod.id}`)}
                      icon={<IconComponent size={15} />}
                      title={mod.name}
                      subtitle={mod.slug ? `/${mod.slug}` : undefined}
                      description={mod.description || 'No description provided.'}
                      badge={
                        isPlatform ? (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/20">
                            System
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/20">
                            Custom
                          </span>
                        )
                      }
                      actions={
                        !mod.isTemplate ? (
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => handleDuplicateModule(e, mod)}
                              disabled={duplicatingId === mod.id}
                              className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer disabled:opacity-50"
                              title="Duplicate Module"
                            >
                              {duplicatingId === mod.id ? <AuroraSpinner size={13} className="text-indigo-500" /> : <Copy size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteClick(e, mod)}
                              disabled={deletingId === mod.id}
                              className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
                              title="Delete Module"
                            >
                              {deletingId === mod.id ? <AuroraSpinner size={13} className="text-rose-500" /> : <Trash2 size={13} />}
                            </button>
                          </div>
                        ) : undefined
                      }
                      footerLeft={
                        fieldCount !== null
                          ? `${fieldCount} ${fieldCount === 1 ? 'field' : 'fields'}`
                          : 'Module schema'
                      }
                      footerRight={
                        typeof mod.recordCount === 'number'
                          ? `${mod.recordCount} ${mod.recordCount === 1 ? 'record' : 'records'}`
                          : undefined
                      }
                    />
                  );
                })}
              </BuilderLibraryGrid>
            )}
          </div>

          <DeleteModuleModal
            isOpen={Boolean(moduleToDelete)}
            onClose={() => setModuleToDelete(null)}
            onConfirm={confirmDeleteModule}
            module={moduleToDelete}
            tenantId={tenant?.id || ''}
          />
        </StudioAccessGuard>
      ) : (
        <div className="flex-1 min-h-0 w-full h-full flex flex-col">
          <Outlet />
        </div>
      )}
    </div>
  );
};
