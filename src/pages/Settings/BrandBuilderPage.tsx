import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Palette,
  Plus,
  Search,
  Trash2,
  RefreshCw,
  Star,
  X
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
import { toast } from 'sonner';

import { NewBrandModal } from '../../components/Modals/NewBrandModal';

export const BrandBuilderPage: React.FC = () => {
  const navigate = useNavigate();
  const { tenant } = usePlatform();
  const { 
    brandKits, 
    loading, 
    refetch, 
    deleteBrandKit
  } = useBrandKits();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modal State
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  // Delete State
  const [brandToDelete, setBrandToDelete] = useState<BrandKit | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleOpenStudio = (brandId: string) => {
    navigate(`/workspace/settings/builder/brand/${brandId}`);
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
          itemType: 'BRAND_KIT',
          itemId: b.id,
          title: b.name,
          subtitle: b.description || `Brand Profile (${b.slug})`,
          payload: b
        });
      }
      await deleteBrandKit(b.id);
      toast.success(`Brand Profile "${b.name}" moved to Recycling Bin.`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete brand profile.');
    } finally {
      setIsDeleting(false);
      setBrandToDelete(null);
    }
  };

  // Filtering
  const filteredBrands = brandKits.filter(brand => {
    const matchesCategory = 
      activeTab === 'all' ||
      (activeTab === 'default' && brand.isDefault) ||
      (activeTab === 'custom' && !brand.isDefault);

    const matchesSearch = 
      searchQuery === '' ||
      brand.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (brand.description && brand.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      brand.slug.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = 
      statusFilter === 'all' ||
      (statusFilter === 'default' && brand.isDefault) ||
      (statusFilter === 'secondary' && !brand.isDefault);

    return matchesCategory && matchesSearch && matchesStatus;
  });

  return (
    <LicenseGate fallback={<div className="p-10"><LicenseRestrictedPlaceholder /></div>}>
      <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50">
        {/* Standard Page Header matching Sites / Modules / Forms */}
        <PageHeader 
          title="Brands"
          description="Build, customize, and manage tenant-wide brand profiles, design tokens, typography, letterheads, and AI voice guidelines."
          actions={
            <div className="flex items-center gap-2">
              <button
                onClick={refetch}
                className="p-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-xl transition-all cursor-pointer"
                title="Refresh Brand Profiles"
              >
                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              </button>
              <Button
                onClick={() => setIsNewModalOpen(true)}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Plus size={16} />
                <span>Create</span>
              </Button>
            </div>
          }
        />

        <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
          {/* Compact Search & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
              <input
                type="text"
                placeholder="Search brand profiles..."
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

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {/* Category Pills */}
              <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                {[
                  { id: 'all', label: 'All Brands' },
                  { id: 'default', label: 'Default' },
                  { id: 'custom', label: 'Custom' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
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

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 px-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="default">Default Brand</option>
                <option value="secondary">Secondary Profiles</option>
              </select>
            </div>
          </div>

          {loading ? (
            <BuilderLibraryGrid>
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="h-[136px] rounded-xl bg-zinc-100 dark:bg-zinc-900 animate-pulse border border-zinc-200/80 dark:border-zinc-800" />
              ))}
            </BuilderLibraryGrid>
          ) : filteredBrands.length === 0 ? (
            <EmptyState
              icon={Palette}
              title="No brand profiles created"
              description="Build, manage, and extend tenant-wide brand profiles, design tokens, typography, and AI voice guidelines."
              action={{
                label: "Create Brand Profile",
                onClick: () => setIsNewModalOpen(true)
              }}
            />
          ) : (
            <BuilderLibraryGrid>
              {filteredBrands.map((brand) => {
                const colors = brand.colors || {
                  primary: '#4f46e5',
                  secondary: '#0ea5e9',
                  accent: '#6366f1',
                  chartPalette: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']
                };
                const assets = brand.assets || {};
                const connectedSitesCount = brand._count?.sites || brand.sites?.length || 0;

                return (
                  <BuilderLibraryCard
                    key={brand.id}
                    onClick={() => handleOpenStudio(brand.id)}
                    icon={
                      assets.logoLight || assets.logoDark ? (
                        <img src={assets.logoLight || assets.logoDark} alt={brand.name} className="w-5 h-5 object-contain" />
                      ) : (
                        <Palette size={15} />
                      )
                    }
                    title={brand.name}
                    subtitle={`/${brand.slug}`}
                    description={brand.description || 'Primary corporate identity and design tokens profile.'}
                    badge={
                      brand.isDefault ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/20">
                          <Star size={9} className="fill-current" />
                          Default
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                          Secondary
                        </span>
                      )
                    }
                    actions={
                      brandKits.length > 1 ? (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteClick(e, brand)}
                          className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Delete Brand Profile"
                        >
                          <Trash2 size={13} />
                        </button>
                      ) : undefined
                    }
                    meta={
                      <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-zinc-100/80 dark:bg-zinc-800/80 border border-zinc-200/60 dark:border-zinc-700/60">
                        <span className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: colors.primary || '#4f46e5' }} title={`Primary: ${colors.primary}`} />
                        <span className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: colors.secondary || '#0ea5e9' }} title={`Secondary: ${colors.secondary}`} />
                        <span className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: colors.accent || '#6366f1' }} title={`Accent: ${colors.accent}`} />
                      </div>
                    }
                    footerLeft={`${connectedSitesCount} ${connectedSitesCount === 1 ? 'site' : 'sites'}`}
                  />
                );
              })}
            </BuilderLibraryGrid>
          )}
        </div>

        {/* New Brand Modal (Blank, Template, AI) */}
        <NewBrandModal
          isOpen={isNewModalOpen}
          onClose={() => setIsNewModalOpen(false)}
        />

        {/* Delete Confirmation Modal */}
        <DeleteConfirmationModal
          isOpen={!!brandToDelete}
          onClose={() => setBrandToDelete(null)}
          onConfirm={confirmDeleteBrand}
          isDeleting={isDeleting}
          title="Delete Brand Profile"
          itemName={brandToDelete?.name || 'Brand Profile'}
          description="Are you sure you want to delete this brand profile? It will be moved to the Recycling Bin and detached from connected sites."
        />
      </div>
    </LicenseGate>
  );
};

export default BrandBuilderPage;
