import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './useAuth';
import { usePlatform } from './usePlatform';
import { BrandKitService, type BrandKit, type AIPaletteSuggestion } from '../services/brandKitService';
import { getSharedSocket } from '../lib/socketClient';
import { toast } from 'sonner';

export function useBrandKits() {
  const { session, loading: authLoading } = useAuth();
  const { tenant } = usePlatform();
  const [brandKits, setBrandKits] = useState<BrandKit[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBrandKits = useCallback(async (forceRefresh?: boolean | any) => {
    if (authLoading) return;
    const effectiveToken = session?.access_token || (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_token') || undefined : undefined);
    const effectiveTenantId = tenant?.id || (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_tenant_id') || undefined : undefined);

    if (!effectiveToken || !effectiveTenantId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const shouldForce = Boolean(forceRefresh);
      const data = await BrandKitService.getBrandKits(effectiveToken, effectiveTenantId, shouldForce);
      setBrandKits(data);
    } catch (err: any) {
      console.error('[useBrandKits] fetch error:', err);
      setError(err.message || 'Failed to load brand kits');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token, tenant?.id, authLoading]);

  useEffect(() => {
    fetchBrandKits();
  }, [fetchBrandKits]);

  // Real-time cross-tab / cross-user brand sync
  useEffect(() => {
    if (authLoading) return;
    const effectiveToken = session?.access_token || (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_token') || undefined : undefined);
    const effectiveTenantId = tenant?.id || (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_tenant_id') || undefined : undefined);
    if (!effectiveToken || !effectiveTenantId) return;

    const socket = getSharedSocket(effectiveToken, effectiveTenantId);
    if (!socket) return;

    const handleBrandUpdated = () => {
      fetchBrandKits(true);
    };

    socket.on('brand_updated', handleBrandUpdated);
    return () => {
      socket.off('brand_updated', handleBrandUpdated);
    };
  }, [session?.access_token, tenant?.id, authLoading, fetchBrandKits]);

  const defaultBrandKit = useMemo(() => {
    return brandKits.find(b => b.isDefault) || brandKits[0] || null;
  }, [brandKits]);

  const createBrandKit = async (data: Partial<BrandKit>): Promise<BrandKit> => {
    try {
      const created = await BrandKitService.createBrandKit(data, session?.access_token, tenant?.id);
      toast.success(`Brand "${created.name}" created.`);
      await fetchBrandKits(true);
      return created;
    } catch (err: any) {
      toast.error(err.message || 'Unable to create brand.');
      throw err;
    }
  };

  const updateBrandKit = async (id: string, data: Partial<BrandKit>): Promise<BrandKit> => {
    try {
      const updated = await BrandKitService.updateBrandKit(id, data, session?.access_token, tenant?.id);
      toast.success('Brand changes saved.');
      await fetchBrandKits(true);
      return updated;
    } catch (err: any) {
      toast.error(err.message || 'Unable to save brand changes.');
      throw err;
    }
  };

  const setDefaultBrandKit = async (id: string): Promise<void> => {
    try {
      await BrandKitService.setDefaultBrandKit(id, session?.access_token, tenant?.id);
      toast.success('Default brand updated.');
      await fetchBrandKits(true);
    } catch (err: any) {
      toast.error(err.message || 'Unable to set default brand.');
      throw err;
    }
  };

  const deleteBrandKit = async (id: string, options?: { silent?: boolean }): Promise<void> => {
    try {
      await BrandKitService.deleteBrandKit(id, session?.access_token, tenant?.id);
      if (!options?.silent) {
        toast.success('Brand deleted.');
      }
      await fetchBrandKits(true);
    } catch (err: any) {
      toast.error(err.message || 'Unable to delete brand.');
      throw err;
    }
  };

  const generateAIPalette = async (params: { prompt?: string; industry?: string; brandName?: string }): Promise<AIPaletteSuggestion> => {
    try {
      return await BrandKitService.generateAIPalette(params, session?.access_token, tenant?.id);
    } catch (err: any) {
      toast.error(err.message || 'Unable to generate brand theme.');
      throw err;
    }
  };

  const generateAILogo = async (params: { prompt?: string; industry?: string; brandName?: string }) => {
    try {
      return await BrandKitService.generateAILogo(params, session?.access_token, tenant?.id);
    } catch (err: any) {
      toast.error(err.message || 'Unable to generate logo suggestion.');
      throw err;
    }
  };

  /**
   * Helper to resolve CSS variables and theme tokens from a given brandId or kit,
   * falling back to the default brand kit or tenant configuration.
   */
  const resolveBrandTokens = useCallback((brandIdOrKit?: string | BrandKit | null) => {
    let brand: BrandKit | null = null;
    if (typeof brandIdOrKit === 'string') {
      brand = brandKits.find(b => b.id === brandIdOrKit) || defaultBrandKit;
    } else if (brandIdOrKit && typeof brandIdOrKit === 'object') {
      brand = brandIdOrKit;
    } else {
      brand = defaultBrandKit;
    }

    const colors = brand?.colors || {
      primary: (tenant?.branding as any)?.primaryColor || '#4f46e5',
      secondary: '#0ea5e9',
      accent: (tenant?.branding as any)?.accentColor || '#6366f1',
      background: '#ffffff',
      surface: '#f8fafc',
      text: '#0f172a',
      muted: '#64748b',
      border: '#e2e8f0',
      chartPalette: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']
    };

    const assets = brand?.assets || {
      logoLight: (tenant?.branding as any)?.logoUrl || '',
      logoDark: (tenant?.branding as any)?.logoDarkUrl || (tenant?.branding as any)?.logoUrl || '',
      favicon: (tenant?.branding as any)?.faviconUrl || ''
    };

    const typography = brand?.typography || {
      headingFont: 'Plus Jakarta Sans',
      bodyFont: 'Inter',
      monoFont: 'JetBrains Mono',
      fontSizeScale: 'medium'
    };

    const styling = brand?.styling || {
      borderRadius: '12px',
      buttonStyle: 'rounded',
      elevation: 'subtle'
    };

    return {
      brand,
      brandName: brand?.name || tenant?.name || 'Aurora Brand',
      primaryColor: colors.primary,
      secondaryColor: colors.secondary,
      accentColor: colors.accent,
      chartPalette: colors.chartPalette || ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'],
      logoLight: assets.logoLight,
      logoDark: assets.logoDark,
      favicon: assets.favicon,
      headingFont: typography.headingFont,
      bodyFont: typography.bodyFont,
      borderRadius: styling.borderRadius,
      cssVariables: {
        '--brand-primary': colors.primary,
        '--brand-secondary': colors.secondary,
        '--brand-accent': colors.accent,
        '--brand-heading-font': typography.headingFont,
        '--brand-body-font': typography.bodyFont,
        '--brand-radius': styling.borderRadius
      } as React.CSSProperties
    };
  }, [brandKits, defaultBrandKit, tenant]);

  return {
    brandKits,
    defaultBrandKit,
    loading,
    error,
    refetch: fetchBrandKits,
    createBrandKit,
    updateBrandKit,
    setDefaultBrandKit,
    deleteBrandKit,
    generateAIPalette,
    generateAILogo,
    resolveBrandTokens
  };
}
