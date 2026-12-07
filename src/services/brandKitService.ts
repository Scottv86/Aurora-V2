import { API_BASE_URL } from '../config';

export interface BrandAssets {
  logoLight?: string;
  logoDark?: string;
  iconMark?: string;
  favicon?: string;
  letterheadBanner?: string;
  socialOgImage?: string;
  watermark?: string;
}

export interface BrandDarkColors {
  primary?: string;
  background?: string;
  surface?: string;
  text?: string;
  muted?: string;
  border?: string;
}

export interface BrandColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  success?: string;
  warning?: string;
  danger?: string;
  info?: string;
  dark?: BrandDarkColors;
  chartPalette: string[];
}

export interface BrandTextRoleStyle {
  size: string;
  weight: number;
  lineHeight: string;
  letterSpacing: string;
  transform?: 'none' | 'uppercase';
}

export interface BrandTypeScale {
  h1: BrandTextRoleStyle;
  h2: BrandTextRoleStyle;
  h3: BrandTextRoleStyle;
  body: BrandTextRoleStyle;
  label: BrandTextRoleStyle;
}

export interface BrandTypography {
  headingFont: string;
  bodyFont: string;
  monoFont: string;
  fontSizeScale: 'compact' | 'medium' | 'spacious';
  scale?: Partial<BrandTypeScale>;
}

export interface BrandStyling {
  borderRadius: string; // e.g. '4px', '12px', '20px'
  buttonStyle: 'rounded' | 'pill' | 'square';
  buttonFill?: 'solid' | 'soft' | 'outline';
  buttonUppercase?: boolean;
  inputStyle?: 'outlined' | 'filled' | 'underlined';
  badgeStyle?: 'soft' | 'solid' | 'outline';
  badgeShape?: 'pill' | 'rounded';
  tableStriping?: 'none' | 'subtle';
  tableHeaderStyle?: 'tinted' | 'border';
  elevation: 'flat' | 'subtle' | 'elevated';
  borderWeight?: 'subtle' | 'defined';
  themeMode?: 'light' | 'dark' | 'system';
  neutralPreset?: 'neutral' | 'slate' | 'stone';
  headerLayout?: 'top_right' | 'centered' | 'minimal' | 'full_banner';
  headerSurface?: 'light' | 'dark' | 'primary';
  navLinkStyle?: 'underline' | 'pill' | 'glow' | 'minimal';
  loginLayout?: 'centered' | 'split';
  documentHeaderAlign?: 'split' | 'left' | 'centered';
  documentFooterText?: string;
  documentWatermarkText?: string;
}

export interface BrandVoiceAndTone {
  tone?: string;
  boilerplate?: string;
  tagline?: string;
  prohibitedWords?: string[];
  audiencePersona?: string;
  guidelines?: string;
}

export interface BrandEmailDefaults {
  signatureTemplate?: string;
  disclaimer?: string;
  socialLinks?: {
    website?: string;
    linkedin?: string;
    twitter?: string;
    github?: string;
  };
}

export interface BrandKit {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  description?: string | null;
  isDefault: boolean;
  assets: BrandAssets;
  colors: BrandColors;
  typography: BrandTypography;
  styling: BrandStyling;
  voiceAndTone: BrandVoiceAndTone;
  emailDefaults: BrandEmailDefaults;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  _count?: {
    sites: number;
  };
  sites?: Array<{ id: string; name: string; domain: string; status: string }>;
}

export interface AIPaletteSuggestion {
  colors: BrandColors;
  typography: BrandTypography;
  styling: BrandStyling;
  voiceAndTone: BrandVoiceAndTone;
  usedFallback?: boolean;
}

export interface AILogoSuggestion {
  markType: string;
  layout: string;
  tagline?: string;
  fontFamily?: string;
  rationale?: string;
  usedFallback?: boolean;
}

export interface BrandUsageReport {
  brandId: string;
  isDefault: boolean;
  sites: Array<{ id: string; name: string; domain: string; status: string; type?: string }>;
  inheritedSitesCount: number;
  reportsCount: number;
  inboxSignatures: Array<{ id: string; name: string; isDefault: boolean; updatedAt: string }>;
  totalDirectReferences: number;
}

export interface ImportedWebsiteBrand {
  name: string;
  description?: string;
  colors: Partial<BrandColors>;
  assets: Partial<BrandAssets>;
  emailDefaults?: Partial<BrandEmailDefaults>;
  detectedColorsCount: number;
}

const brandKitsCache = new Map<string, { data: BrandKit[]; timestamp: number }>();
const inFlightBrandKits = new Map<string, Promise<BrandKit[]>>();
const BRAND_KITS_TTL_MS = 30_000;

export class BrandKitService {
  private static resolveAuth(token?: string, tenantId?: string) {
    const resolvedToken = token || (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_token') || undefined : undefined);
    const resolvedTenantId = tenantId || (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_tenant_id') || undefined : undefined);
    return { token: resolvedToken, tenantId: resolvedTenantId };
  }

  private static getHeaders(token?: string, tenantId?: string) {
    const resolved = this.resolveAuth(token, tenantId);
    return {
      'Content-Type': 'application/json',
      ...(resolved.token ? { Authorization: `Bearer ${resolved.token}` } : {}),
      ...(resolved.tenantId ? { 'x-tenant-id': resolved.tenantId } : {})
    };
  }

  static invalidateCache(tenantId?: string) {
    if (tenantId) {
      brandKitsCache.delete(tenantId);
    } else {
      brandKitsCache.clear();
    }
  }

  static async getBrandKits(token?: string, tenantId?: string, forceRefresh = false): Promise<BrandKit[]> {
    const resolved = this.resolveAuth(token, tenantId);
    if (!resolved.token || !resolved.tenantId) {
      return [];
    }

    const cached = brandKitsCache.get(resolved.tenantId);
    if (!forceRefresh && cached && Date.now() - cached.timestamp < BRAND_KITS_TTL_MS) {
      return cached.data;
    }

    if (inFlightBrandKits.has(resolved.tenantId)) {
      return inFlightBrandKits.get(resolved.tenantId)!;
    }

    const promise = (async () => {
      const res = await fetch(`${API_BASE_URL}/api/brand-kits`, {
        headers: this.getHeaders(resolved.token, resolved.tenantId)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to fetch brand kits');
      }
      const data: BrandKit[] = await res.json();
      brandKitsCache.set(resolved.tenantId!, { data, timestamp: Date.now() });
      return data;
    })().finally(() => {
      inFlightBrandKits.delete(resolved.tenantId!);
    });

    inFlightBrandKits.set(resolved.tenantId, promise);
    return promise;
  }

  static async getBrandKit(id: string, token?: string, tenantId?: string): Promise<BrandKit> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/${id}`, {
      headers: this.getHeaders(token, tenantId)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch brand kit');
    }
    return res.json();
  }

  static async createBrandKit(
    data: Partial<BrandKit>,
    token?: string,
    tenantId?: string
  ): Promise<BrandKit> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits`, {
      method: 'POST',
      headers: this.getHeaders(token, tenantId),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create brand kit');
    }
    this.invalidateCache(tenantId);
    return res.json();
  }

  static async updateBrandKit(
    id: string,
    data: Partial<BrandKit>,
    token?: string,
    tenantId?: string
  ): Promise<BrandKit> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(token, tenantId),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update brand kit');
    }
    this.invalidateCache(tenantId);
    return res.json();
  }

  static async setDefaultBrandKit(id: string, token?: string, tenantId?: string): Promise<BrandKit> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/${id}/set-default`, {
      method: 'POST',
      headers: this.getHeaders(token, tenantId)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to set default brand kit');
    }
    this.invalidateCache(tenantId);
    return res.json();
  }

  static async deleteBrandKit(id: string, token?: string, tenantId?: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders(token, tenantId)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete brand kit');
    }
    this.invalidateCache(tenantId);
    return res.json();
  }

  static async generateAIPalette(
    params: { prompt?: string; industry?: string; brandName?: string },
    token?: string,
    tenantId?: string
  ): Promise<AIPaletteSuggestion> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/generate-palette`, {
      method: 'POST',
      headers: this.getHeaders(token, tenantId),
      body: JSON.stringify(params)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Unable to generate brand theme');
    }
    return res.json();
  }

  static async generateAILogo(
    params: { prompt?: string; industry?: string; brandName?: string },
    token?: string,
    tenantId?: string
  ): Promise<AILogoSuggestion> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/generate-logo`, {
      method: 'POST',
      headers: this.getHeaders(token, tenantId),
      body: JSON.stringify(params)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Unable to generate logo style');
    }
    return res.json();
  }

  static async importFromUrl(
    url: string,
    token?: string,
    tenantId?: string
  ): Promise<ImportedWebsiteBrand> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/import-from-url`, {
      method: 'POST',
      headers: this.getHeaders(token, tenantId),
      body: JSON.stringify({ url })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Unable to import brand from website');
    }
    return res.json();
  }

  static async getUsage(
    id: string,
    token?: string,
    tenantId?: string
  ): Promise<BrandUsageReport> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/${id}/usage`, {
      headers: this.getHeaders(token, tenantId)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Unable to load brand usage');
    }
    return res.json();
  }

  static async reassignSites(
    id: string,
    targetBrandId: string,
    token?: string,
    tenantId?: string
  ): Promise<{ success: boolean; reassignedCount: number; targetBrandName: string }> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/${id}/reassign-sites`, {
      method: 'POST',
      headers: this.getHeaders(token, tenantId),
      body: JSON.stringify({ targetBrandId })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Unable to reassign sites');
    }
    this.invalidateCache(tenantId);
    return res.json();
  }

  static async syncInboxSignature(
    id: string,
    token?: string,
    tenantId?: string
  ): Promise<{ success: boolean; signature: { id: string; name: string } }> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/${id}/sync-signature`, {
      method: 'POST',
      headers: this.getHeaders(token, tenantId)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Unable to sync email signature');
    }
    return res.json();
  }

  static async testBrandVoice(
    params: {
      sampleText: string;
      brandName?: string;
      tone?: string;
      tagline?: string;
      audiencePersona?: string;
      prohibitedWords?: string[];
    },
    token?: string,
    tenantId?: string
  ): Promise<{ rewritten: string; notes: string; flaggedWords: string[]; usedFallback?: boolean }> {
    const res = await fetch(`${API_BASE_URL}/api/brand-kits/test-voice`, {
      method: 'POST',
      headers: this.getHeaders(token, tenantId),
      body: JSON.stringify(params)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Unable to test brand voice');
    }
    return res.json();
  }
}
