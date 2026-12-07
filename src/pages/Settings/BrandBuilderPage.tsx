import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Palette,
  Plus,
  Search,
  Trash2,
  Star,
  X,
  Copy,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { EmptyState } from '../../components/UI/EmptyState';
import { BuilderLibraryGrid, BuilderLibraryCard } from '../../components/Builders/Common/BuilderLibraryCard';
import { LicenseGate, LicenseRestrictedPlaceholder } from '../../components/Auth/LicenseGate';
import { useBrandKits } from '../../hooks/useBrandKits';
import { BrandKit } from '../../services/brandKitService';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { TrashService } from '../../services/trashService';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { toast } from 'sonner';
import { NewBrandModal } from '../../components/Modals/NewBrandModal';

export const BrandBuilderPage: React.FC = () => {
  const navigate = useNavigate();
  const { tenant } = usePlatform();
  const { session, isSuperAdmin, currentRoleId } = useAuth();
  const {
    brandKits,
    loading,
    error,
    refetch,
    createBrandKit,
    deleteBrandKit,
  } = useBrandKits();

  const canManageBrands = useMemo(() => {
    const role = (currentRoleId || '').toLowerCase();
    return isSuperAdmin || role === 'admin' || role === 'superadmin' || role === 'tenant_admin' || role === 'owner' || role === '';
  }, [isSuperAdmin, currentRoleId]);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'default' | 'custom'>('all');

  // Modal State
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  // Delete & Duplicate State
  const [brandToDelete, setBrandToDelete] = useState<BrandKit | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const handleOpenStudio = (brandId: string) => {
    navigate(`/workspace/settings/builder/brand/${brandId}`);
  };

  const handleDuplicateClick = async (e: React.MouseEvent, brand: BrandKit) => {
    e.stopPropagation();
    if (!canManageBrands || duplicatingId) return;
    setDuplicatingId(brand.id);
    try {
      const created = await createBrandKit({
        name: `${brand.name} (Copy)`,
        description: brand.description || undefined,
        isDefault: false,
        assets: brand.assets,
        colors: brand.colors,
        typography: brand.typography,
        styling: brand.styling,
        voiceAndTone: brand.voiceAndTone,
        emailDefaults: brand.emailDefaults,
      });
      navigate(`/workspace/settings/builder/brand/${created.id}`);
    } catch {
      // toast handled in hook
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleDeleteClick = (e: React.MouseEvent, brand: BrandKit) => {
    e.stopPropagation();
    setBrandToDelete(brand);
  };

  const confirmDeleteBrand = async () => {
    if (!brandToDelete) return;
    const b = brandToDelete;
    setIsDeleting(true);
    try {
      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          token: session?.access_token,
          itemType: 'BRAND_KIT',
          itemId: b.id,
          title: b.name,
          subtitle: b.description || `Brand (${b.slug})`,
          payload: b,
        });
      }
      await deleteBrandKit(b.id, { silent: true });
      toast.success(`Brand "${b.name}" moved to Recycling Bin.`);
    } catch (err: any) {
      toast.error(err.message || 'Unable to delete brand.');
    } finally {
      setIsDeleting(false);
      setBrandToDelete(null);
    }
  };

  const deleteImpactDescription = useMemo(() => {
    if (!brandToDelete) return '';
    const connectedSites = brandToDelete.sites || [];
    const connectedCount = brandToDelete._count?.sites ?? connectedSites.length;
    const parts: string[] = [];

    if (brandToDelete.isDefault) {
      parts.push('This is currently your default brand. Deleting it will automatically promote another brand as the new default.');
    }
    if (connectedCount > 0) {
      const names = connectedSites.slice(0, 3).map((s) => s.name).join(', ');
      const suffix = connectedCount > 3 ? ` and ${connectedCount - 3} more` : '';
      parts.push(
        `Used by ${connectedCount} ${connectedCount === 1 ? 'site' : 'sites'}${names ? ` (${names}${suffix})` : ''}. Deleting it will revert ${connectedCount === 1 ? 'that site' : 'those sites'} to your default brand.`
      );
    }
    parts.push('The brand will be moved to the Recycling Bin, where you can restore it later.');
    return parts.join(' ');
  }, [brandToDelete]);

  // Filtering
  const filteredBrands = brandKits.filter((brand) => {
    const matchesCategory =
      activeTab === 'all' ||
      (activeTab === 'default' && brand.isDefault) ||
      (activeTab === 'custom' && !brand.isDefault);

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      brand.name.toLowerCase().includes(q) ||
      (brand.description && brand.description.toLowerCase().includes(q)) ||
      brand.slug.toLowerCase().includes(q);

    return matchesCategory && matchesSearch;
  });

  return (
    <LicenseGate fallback={<div className="p-10"><LicenseRestrictedPlaceholder /></div>}>
      <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50">
        {/* Standard Page Header matching Modules */}
        <PageHeader
          title="Brands"
          description="Manage your organisation's brand identities, colours, logos, and writing style."
          actions={
            canManageBrands ? (
              <Button
                onClick={() => setIsNewModalOpen(true)}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Plus size={16} />
                <span>Create</span>
              </Button>
            ) : undefined
          }
        />

        <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
          {/* Compact Search & Filter Bar matching Modules */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
              <input
                type="text"
                placeholder="Search brands..."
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
                { id: 'default', label: 'Default' },
                { id: 'custom', label: 'Additional' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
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

          {error ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Unable to load brands
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                    {error}
                  </p>
                </div>
              </div>
              <Button
                onClick={() => refetch(true)}
                className="inline-flex items-center gap-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium px-3 py-1.5 rounded-lg cursor-pointer shrink-0"
              >
                <RefreshCw size={13} />
                <span>Try Again</span>
              </Button>
            </div>
          ) : loading ? (
            <BuilderLibraryGrid>
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-[136px] rounded-xl bg-zinc-100 dark:bg-zinc-900 animate-pulse border border-zinc-200/80 dark:border-zinc-800"
                />
              ))}
            </BuilderLibraryGrid>
          ) : filteredBrands.length === 0 ? (
            <EmptyState
              icon={Palette}
              title={searchQuery ? 'No matching brands' : 'No brands created yet'}
              description={
                searchQuery
                  ? `No brands matched "${searchQuery}". Try a different search term or clear your filters.`
                  : "Create your organisation's brand to apply consistent colours, logos, fonts, and writing style across Aurora."
              }
              action={
                searchQuery
                  ? { label: 'Clear Search', onClick: () => { setSearchQuery(''); setActiveTab('all'); } }
                  : canManageBrands
                  ? { label: 'Create Brand', onClick: () => setIsNewModalOpen(true) }
                  : undefined
              }
            />
          ) : (
            <BuilderLibraryGrid>
              {filteredBrands.map((brand) => {
                const colors = brand.colors || {
                  primary: '#4f46e5',
                  secondary: '#0ea5e9',
                  accent: '#6366f1',
                  chartPalette: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'],
                };
                const assets = brand.assets || {};
                const connectedSitesCount = brand._count?.sites ?? brand.sites?.length ?? 0;

                return (
                  <BuilderLibraryCard
                    key={brand.id}
                    onClick={() => handleOpenStudio(brand.id)}
                    icon={
                      assets.logoDark || assets.logoLight ? (
                        <img
                          src={assets.logoDark || assets.logoLight}
                          alt={brand.name}
                          className="w-5 h-5 object-contain"
                        />
                      ) : (
                        <Palette size={15} />
                      )
                    }
                    title={brand.name}
                    subtitle={`/${brand.slug}`}
                    description={brand.description || 'Organisation brand identity, colours, and writing guidelines.'}
                    badge={
                      brand.isDefault ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/20">
                          <Star size={9} className="fill-current" />
                          Default
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                          Additional
                        </span>
                      )
                    }
                    actions={
                      canManageBrands ? (
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => handleDuplicateClick(e, brand)}
                            disabled={duplicatingId === brand.id}
                            className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer disabled:opacity-50"
                            title="Duplicate Brand"
                          >
                            <Copy size={13} />
                          </button>
                          {brandKits.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => handleDeleteClick(e, brand)}
                              className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Delete Brand"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      ) : undefined
                    }
                    meta={
                      <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-zinc-100/80 dark:bg-zinc-800/80 border border-zinc-200/60 dark:border-zinc-700/60">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/10"
                          style={{ backgroundColor: colors.primary || '#4f46e5' }}
                          title={`Primary: ${colors.primary}`}
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/10"
                          style={{ backgroundColor: colors.secondary || '#0ea5e9' }}
                          title={`Secondary: ${colors.secondary}`}
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/10"
                          style={{ backgroundColor: colors.accent || '#6366f1' }}
                          title={`Accent: ${colors.accent}`}
                        />
                      </div>
                    }
                    footerLeft={`${connectedSitesCount} ${connectedSitesCount === 1 ? 'site' : 'sites'}`}
                    footerRight={brand.typography?.headingFont || 'Plus Jakarta Sans'}
                  />
                );
              })}
            </BuilderLibraryGrid>
          )}
        </div>

        {/* New Brand Modal */}
        <NewBrandModal
          isOpen={isNewModalOpen}
          onClose={() => setIsNewModalOpen(false)}
        />

        {/* Impact-Aware Delete Confirmation Modal */}
        <DeleteConfirmationModal
          isOpen={!!brandToDelete}
          onClose={() => setBrandToDelete(null)}
          onConfirm={confirmDeleteBrand}
          isDeleting={isDeleting}
          title="Delete Brand"
          itemName={brandToDelete?.name || 'Brand'}
          description={deleteImpactDescription}
        />
      </div>
    </LicenseGate>
  );
};

export default BrandBuilderPage;
