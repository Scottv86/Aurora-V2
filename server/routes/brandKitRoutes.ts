import { Router, Response } from 'express';
import { TenantRequest, requireTenantAdmin } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';
import { GoogleGenAI } from '@google/genai';
import { checkAIFeatureOrThrow } from '../lib/aiPermissions';
import { emitTenantUpdate } from '../socket';

const router = Router();

async function recordBrandAudit(
  db: any,
  req: TenantRequest,
  tenantId: string,
  action: string,
  resourceId: string,
  oldValue?: any,
  newValue?: any
) {
  try {
    const auditModel = db?.auditLog || (globalPrisma as any).auditLog;
    if (!auditModel) return;
    const actorId = (req as any).user?.email || (req as any).user?.id || (req as any).user?.uid || 'system';
    await auditModel.create({
      data: {
        tenantId,
        actorId: String(actorId),
        action,
        resourceId,
        ...(oldValue !== undefined ? { oldValue } : {}),
        ...(newValue !== undefined ? { newValue } : {}),
      }
    });
  } catch (err: any) {
    console.warn('[BrandKitsAPI] Audit log write skipped:', err?.message);
  }
}

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function isSafeAssetUrl(url: unknown): boolean {
  if (url === undefined || url === null || url === '') return true;
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return true;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml)(;charset=[^;,]+)?(;base64|,)/i.test(trimmed)) {
    return true;
  }
  return false;
}

function sanitizeAssets(assets: any): Record<string, string> | undefined {
  if (!assets || typeof assets !== 'object') return undefined;
  const cleaned: Record<string, string> = {};
  const allowedKeys = ['logoLight', 'logoDark', 'iconMark', 'favicon', 'letterheadBanner', 'socialOgImage', 'watermark'];
  for (const key of allowedKeys) {
    if (key in assets) {
      const val = assets[key];
      if (!isSafeAssetUrl(val)) {
        throw new Error(`Invalid URL for ${key}. Only https://, http://, or image data URLs are allowed.`);
      }
      cleaned[key] = typeof val === 'string' ? val.trim() : '';
    }
  }
  return cleaned;
}

function sanitizeColors(colors: any): any {
  if (!colors || typeof colors !== 'object') return undefined;
  const cleaned: Record<string, any> = { ...colors };
  const colorFields = [
    'primary', 'secondary', 'accent',
    'background', 'surface', 'text', 'muted', 'border',
    'success', 'warning', 'danger', 'info'
  ];
  for (const field of colorFields) {
    if (cleaned[field] !== undefined && cleaned[field] !== null && cleaned[field] !== '') {
      const val = String(cleaned[field]).trim();
      if (!HEX_COLOR_RE.test(val)) {
        throw new Error(`Invalid hex color value for ${field}: "${val}"`);
      }
      cleaned[field] = val;
    }
  }
  if (cleaned.dark && typeof cleaned.dark === 'object') {
    const darkFields = ['primary', 'background', 'surface', 'text', 'muted', 'border'];
    const darkCleaned: Record<string, string> = {};
    for (const df of darkFields) {
      if (cleaned.dark[df] !== undefined && cleaned.dark[df] !== null && cleaned.dark[df] !== '') {
        const val = String(cleaned.dark[df]).trim();
        if (!HEX_COLOR_RE.test(val)) {
          throw new Error(`Invalid dark mode hex color for ${df}: "${val}"`);
        }
        darkCleaned[df] = val;
      }
    }
    cleaned.dark = darkCleaned;
  }
  if (Array.isArray(cleaned.chartPalette)) {
    cleaned.chartPalette = cleaned.chartPalette
      .map((c: any) => String(c).trim())
      .filter((c: string) => HEX_COLOR_RE.test(c));
  }
  return cleaned;
}

const getDbContext = async (req: TenantRequest) => {
  const tenantId = req.tenantId;
  if (!tenantId) {
    throw Object.assign(new Error('Tenant context is required'), { statusCode: 400 });
  }
  const db = req.db || globalPrisma;
  const existingTenant = await globalPrisma.tenant.findUnique({
    where: { id: tenantId }
  });
  if (!existingTenant) {
    throw Object.assign(new Error('Tenant not found'), { statusCode: 404 });
  }
  return { db, tenantId: existingTenant.id, tenant: existingTenant };
};

async function syncDefaultBrandToTenant(db: any, tenantId: string, brand: any) {
  if (!brand?.colors) return;
  const tenantRow = await globalPrisma.tenant.findUnique({
    where: { id: tenantId },
    select: { branding: true }
  });
  const existingBranding = (tenantRow?.branding && typeof tenantRow.branding === 'object')
    ? (tenantRow.branding as Record<string, any>)
    : {};
  const colorsObj = brand.colors as any;
  const assetsObj = (brand.assets || {}) as any;
  const stylingObj = (brand.styling || {}) as any;

  await (db as any).tenant.update({
    where: { id: tenantId },
    data: {
      branding: {
        ...existingBranding,
        primaryColor: colorsObj.primary || existingBranding.primaryColor || '#4f46e5',
        accentColor: colorsObj.accent || existingBranding.accentColor || '#6366f1',
        logoUrl: assetsObj.logoLight || assetsObj.logoDark || existingBranding.logoUrl || '',
        faviconUrl: assetsObj.favicon || existingBranding.faviconUrl || '',
        ...(stylingObj.themeMode ? { forceDarkMode: stylingObj.themeMode === 'dark' } : {}),
        useTenantBranding: existingBranding.useTenantBranding ?? true
      }
    }
  });
}

function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '') || 'brand';
}

// Auto-seed default brand kit if none exists
async function ensureDefaultBrandKit(db: any, tenantId: string, tenant?: any) {
  const count = await db.brandKit.count({ where: { tenantId } });
  if (count === 0) {
    const tenantObj = tenant || await db.tenant.findUnique({ where: { id: tenantId } });
    const tb = (tenantObj?.branding as any) || {};
    
    const defaultKit = await db.brandKit.create({
      data: {
        tenantId,
        name: tenantObj?.name ? `${tenantObj.name} Default` : 'Core Brand',
        slug: 'core-brand',
        description: 'Primary corporate identity and default brand kit for organization portals, documents, and reports.',
        isDefault: true,
        assets: {
          logoLight: tb.logoUrl || '',
          logoDark: tb.logoDarkUrl || tb.logoUrl || '',
          iconMark: tb.faviconUrl || '',
          favicon: tb.faviconUrl || '',
          letterheadBanner: '',
          socialOgImage: '',
          watermark: ''
        },
        colors: {
          primary: tb.primaryColor || '#4f46e5',
          secondary: '#0ea5e9',
          accent: tb.accentColor || '#6366f1',
          background: '#ffffff',
          surface: '#f8fafc',
          text: '#0f172a',
          muted: '#64748b',
          border: '#e2e8f0',
          chartPalette: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']
        },
        typography: {
          headingFont: 'Plus Jakarta Sans',
          bodyFont: 'Inter',
          monoFont: 'JetBrains Mono',
          fontSizeScale: 'medium'
        },
        styling: {
          borderRadius: '12px',
          buttonStyle: 'rounded',
          elevation: 'subtle',
          headerLayout: 'top_right',
          navLinkStyle: 'underline'
        },
        voiceAndTone: {
          tone: 'Professional & Approachable',
          boilerplate: `${tenantObj?.name || 'Our organization'} delivers enterprise excellence and modern collaborative workflows.`,
          tagline: 'Modern Platform Excellence',
          prohibitedWords: ['synergy', 'disruptive', 'cheap'],
          audiencePersona: 'Enterprise decision makers, managers, and internal team members'
        },
        emailDefaults: {
          signatureTemplate: 'standard',
          disclaimer: 'This email and any attachments are confidential and intended solely for the recipient.',
          socialLinks: {
            website: `https://${tenantObj?.subdomain || 'aurora'}.aurora.platform`,
            linkedin: '',
            twitter: ''
          }
        },
        metadata: {
          createdAutomatically: true
        }
      }
    });

    return [defaultKit];
  }
  return null;
}

// GET /api/brand-kits - Fetch all brand kits
router.get('/', async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId, tenant } = await getDbContext(req);
    await ensureDefaultBrandKit(db, tenantId, tenant);

    const brandKits = await (db as any).brandKit.findMany({
      where: { tenantId },
      include: {
        _count: {
          select: { sites: true }
        },
        sites: {
          select: { id: true, name: true, domain: true, status: true }
        }
      },
      orderBy: [
        { isDefault: 'desc' },
        { createdAt: 'asc' }
      ]
    });

    res.json(brandKits);
  } catch (err: any) {
    console.error('[BrandKitsAPI] GET / Error:', err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to load brands. Please try again.' });
  }
});

// POST /api/brand-kits/import-from-url - Extract brand assets & colours from a public website
router.post('/import-from-url', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    await getDbContext(req);
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      return res.status(400).json({ error: 'Please enter a website URL.' });
    }

    const normalizedInput = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(normalizedInput);
    } catch {
      return res.status(400).json({ error: 'Please enter a valid website URL (e.g. https://example.com).' });
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return res.status(400).json({ error: 'Only http:// and https:// websites are supported.' });
    }

    // SSRF guard: block localhost, internal domains, and private IP ranges
    const host = parsedUrl.hostname.toLowerCase();
    const isBlockedHost =
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '::1' ||
      host.startsWith('[::1]') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host);

    if (isBlockedHost) {
      return res.status(400).json({ error: 'Private or local network addresses cannot be imported.' });
    }

    const response = await fetch(parsedUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'AuroraBrandImporter/1.0 (+https://aurora.platform)',
        'Accept': 'text/html,application/xhtml+xml'
      }
    });

    if (!response.ok) {
      return res.status(400).json({ error: `Could not reach website (HTTP ${response.status}).` });
    }

    const html = (await response.text()).slice(0, 512_000);
    const baseUrl = response.url || parsedUrl.toString();

    const resolveRel = (href?: string): string => {
      if (!href) return '';
      try {
        const resolved = new URL(href.trim(), baseUrl).toString();
        return isSafeAssetUrl(resolved) ? resolved : '';
      } catch {
        return '';
      }
    };

    const getMeta = (attr: string, value: string): string => {
      const re1 = new RegExp(`<meta[^>]+${attr}=["']${value}["'][^>]+content=["']([^"']+)["']`, 'i');
      const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${value}["']`, 'i');
      return (html.match(re1)?.[1] || html.match(re2)?.[1] || '').trim();
    };

    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() || '';
    const siteName =
      getMeta('property', 'og:site_name') ||
      titleMatch.split(/[|\-–—·]/)[0]?.trim() ||
      host.replace(/^www\./, '').split('.')[0];
    const description = getMeta('name', 'description') || getMeta('property', 'og:description') || '';

    const themeColor = getMeta('name', 'theme-color');
    const iconMatch =
      html.match(/<link[^>]+rel=["'][^"']*apple-touch-icon[^"']*["'][^>]+href=["']([^"']+)["']/i)?.[1] ||
      html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/i)?.[1] ||
      html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*icon[^"']*["']/i)?.[1] ||
      '/favicon.ico';
    const favicon = resolveRel(iconMatch);

    const ogImage = resolveRel(getMeta('property', 'og:image'));
    const logoImgMatch =
      html.match(/<img[^>]+(?:class|id|alt|src)=["'][^"']*logo[^"']*["'][^>]+src=["']([^"']+)["']/i)?.[1] ||
      html.match(/<img[^>]+src=["']([^"']*logo[^"']*)["']/i)?.[1];
    const detectedLogo = resolveRel(logoImgMatch) || '';

    // Extract saturated hex colors from meta theme-color & inline styles
    const hexMatches = Array.from(new Set([
      ...(themeColor && HEX_COLOR_RE.test(themeColor) ? [themeColor.toLowerCase()] : []),
      ...(html.match(/#[0-9a-fA-F]{6}\b/g) || []).map((h) => h.toLowerCase())
    ])).filter((hex) => {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const delta = max - min;
      // Filter out near-white, near-black, and neutral grays
      return delta >= 28 && max > 35 && min < 235;
    });

    const primary = hexMatches[0] || '#4f46e5';
    const secondary = hexMatches[1] || '#0ea5e9';
    const accent = hexMatches[2] || primary;

    res.json({
      name: siteName ? siteName.charAt(0).toUpperCase() + siteName.slice(1) : 'Imported Brand',
      description,
      colors: {
        primary,
        secondary,
        accent,
        chartPalette: [
          primary,
          secondary,
          accent,
          hexMatches[3] || '#10b981',
          hexMatches[4] || '#f59e0b',
          hexMatches[5] || '#8b5cf6'
        ]
      },
      assets: {
        logoLight: detectedLogo,
        logoDark: detectedLogo,
        favicon,
        socialOgImage: ogImage
      },
      emailDefaults: {
        socialLinks: {
          website: parsedUrl.origin
        }
      },
      detectedColorsCount: hexMatches.length
    });
  } catch (err: any) {
    console.error('[BrandKitsAPI] import-from-url Error:', err);
    res.status(400).json({ error: 'Unable to fetch or parse that website. Check the URL and try again.' });
  }
});

// GET /api/brand-kits/:id/usage - Inspect where a brand is used across Aurora
router.get('/:id/usage', async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId } = await getDbContext(req);
    const { id } = req.params;

    const brandKit = await (db as any).brandKit.findFirst({
      where: { id, tenantId },
      include: {
        sites: {
          select: { id: true, name: true, domain: true, status: true, type: true }
        }
      }
    });

    if (!brandKit) {
      return res.status(404).json({ error: 'Brand not found.' });
    }

    const [inheritedSitesCount, reportsCount, inboxSignatures, contentTemplates] = await Promise.all([
      brandKit.isDefault
        ? (db as any).site.count({ where: { tenantId, brandId: null } }).catch(() => 0)
        : Promise.resolve(0),
      brandKit.isDefault
        ? (db as any).report?.count({ where: { tenantId } }).catch(() => 0) || Promise.resolve(0)
        : Promise.resolve(0),
      (db as any).inboxSignature
        ?.findMany({
          where: { tenantId, name: { contains: brandKit.name, mode: 'insensitive' } },
          select: { id: true, name: true, isDefault: true, updatedAt: true }
        })
        .catch(() => []) || Promise.resolve([]),
      (db as any).documentTemplate
        ?.findMany({
          where: { tenantId, brandKitId: id },
          select: { id: true, name: true, type: true, status: true, updatedAt: true }
        })
        .catch(() => []) || Promise.resolve([])
    ]);

    res.json({
      brandId: brandKit.id,
      isDefault: brandKit.isDefault,
      sites: brandKit.sites || [],
      inheritedSitesCount,
      reportsCount,
      inboxSignatures,
      contentTemplates,
      totalDirectReferences: (brandKit.sites?.length || 0) + (inboxSignatures?.length || 0) + (contentTemplates?.length || 0)
    });
  } catch (err: any) {
    console.error('[BrandKitsAPI] GET /:id/usage Error:', err);
    res.status(err.statusCode || 500).json({ error: 'Unable to load brand usage.' });
  }
});

// POST /api/brand-kits/:id/reassign-sites - Safely move sites from this brand to another brand
router.post('/:id/reassign-sites', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId } = await getDbContext(req);
    const { id } = req.params;
    const { targetBrandId } = req.body || {};

    if (!targetBrandId || typeof targetBrandId !== 'string' || targetBrandId === id) {
      return res.status(400).json({ error: 'Please select a different target brand.' });
    }

    const [source, target] = await Promise.all([
      (db as any).brandKit.findFirst({ where: { id, tenantId } }),
      (db as any).brandKit.findFirst({ where: { id: targetBrandId, tenantId } })
    ]);

    if (!source || !target) {
      return res.status(404).json({ error: 'Brand not found.' });
    }

    const result = await (db as any).site.updateMany({
      where: { brandId: id, tenantId },
      data: { brandId: targetBrandId }
    });

    await recordBrandAudit(db, req, tenantId, 'BRAND_KIT_SITES_REASSIGNED', id, { brandId: id }, { targetBrandId, targetBrandName: target.name, reassignedCount: result.count || 0 });
    emitTenantUpdate(tenantId, 'brand_updated', { id, targetBrandId, action: 'reassign_sites', reassignedCount: result.count || 0 });

    res.json({
      success: true,
      reassignedCount: result.count || 0,
      targetBrandName: target.name
    });
  } catch (err: any) {
    console.error('[BrandKitsAPI] POST /:id/reassign-sites Error:', err);
    res.status(err.statusCode || 500).json({ error: 'Unable to reassign sites.' });
  }
});

// POST /api/brand-kits/:id/sync-signature - Sync brand email defaults to Inbox Signatures
router.post('/:id/sync-signature', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId } = await getDbContext(req);
    const { id } = req.params;

    const brandKit = await (db as any).brandKit.findFirst({
      where: { id, tenantId }
    });

    if (!brandKit) {
      return res.status(404).json({ error: 'Brand not found.' });
    }

    const colors = (brandKit.colors || {}) as any;
    const assets = (brandKit.assets || {}) as any;
    const email = (brandKit.emailDefaults || {}) as any;
    const primary = colors.primary || '#4f46e5';
    const website = email.socialLinks?.website || '';
    const linkedin = email.socialLinks?.linkedin || '';
    const disclaimer = email.disclaimer || '';
    const logoUrl = assets.logoDark || assets.logoLight || '';

    const sigName = `${brandKit.name} Signature`;
    const contentHtml = `<table cellpadding="0" cellspacing="0" style="font-family:Inter,Arial,sans-serif;color:#0f172a;font-size:13px;line-height:1.45;">
  <tr>
    ${logoUrl ? `<td style="padding-right:14px;vertical-align:top;"><img src="${logoUrl}" alt="${brandKit.name}" style="max-height:42px;max-width:140px;object-fit:contain;" /></td>` : ''}
    <td style="border-left:3px solid ${primary};padding-left:12px;">
      <div style="font-weight:700;font-size:14px;color:#0f172a;">{{user.name}}</div>
      <div style="font-size:12px;color:#475569;">{{user.title}}</div>
      <div style="font-weight:600;font-size:12px;color:${primary};margin-top:2px;">${brandKit.name}</div>
      ${website || linkedin ? `<div style="margin-top:6px;font-size:11px;color:#64748b;">${website ? `<a href="${website}" style="color:${primary};text-decoration:none;">${website}</a>` : ''}${website && linkedin ? ' &middot; ' : ''}${linkedin ? `<a href="${linkedin}" style="color:${primary};text-decoration:none;">LinkedIn</a>` : ''}</div>` : ''}
    </td>
  </tr>
  ${disclaimer ? `<tr><td colspan="2" style="padding-top:10px;font-size:10px;color:#94a3b8;font-style:italic;max-width:480px;">${disclaimer}</td></tr>` : ''}
</table>`;

    const contentText = [
      '{{user.name}}',
      '{{user.title}}',
      brandKit.name,
      website,
      linkedin,
      disclaimer ? `\n${disclaimer}` : ''
    ].filter(Boolean).join('\n');

    const existing = await (db as any).inboxSignature.findFirst({
      where: { tenantId, name: sigName }
    });

    const signature = existing
      ? await (db as any).inboxSignature.update({
          where: { id: existing.id },
          data: { contentHtml, contentText, isDefault: Boolean(brandKit.isDefault) }
        })
      : await (db as any).inboxSignature.create({
          data: {
            tenantId,
            name: sigName,
            contentHtml,
            contentText,
            isDefault: Boolean(brandKit.isDefault)
          }
        });

    await recordBrandAudit(db, req, tenantId, 'BRAND_KIT_SIGNATURE_SYNCED', id, undefined, { signatureId: signature?.id, signatureName: sigName });

    res.json({ success: true, signature });
  } catch (err: any) {
    console.error('[BrandKitsAPI] POST /:id/sync-signature Error:', err);
    res.status(err.statusCode || 500).json({ error: 'Unable to sync email signature to Inbox.' });
  }
});

// GET /api/brand-kits/:id - Fetch single brand kit
router.get('/:id', async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId } = await getDbContext(req);
    const { id } = req.params;

    const brandKit = await (db as any).brandKit.findFirst({
      where: { id, tenantId },
      include: {
        sites: {
          select: { id: true, name: true, domain: true, status: true }
        }
      }
    });

    if (!brandKit) {
      return res.status(404).json({ error: 'Brand not found.' });
    }

    res.json(brandKit);
  } catch (err: any) {
    console.error('[BrandKitsAPI] GET /:id Error:', err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to load this brand.' });
  }
});

// POST /api/brand-kits - Create new brand kit
router.post('/', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId } = await getDbContext(req);
    const {
      name,
      description,
      isDefault,
      assets,
      colors,
      typography,
      styling,
      voiceAndTone,
      emailDefaults,
      metadata
    } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Brand name is required.' });
    }

    let safeAssets: Record<string, string> | undefined;
    let safeColors: any;
    try {
      safeAssets = sanitizeAssets(assets);
      safeColors = sanitizeColors(colors);
    } catch (validationErr: any) {
      return res.status(400).json({ error: validationErr.message });
    }

    const baseSlug = slugify(name);
    let uniqueSlug = baseSlug;
    let counter = 1;
    while (await (db as any).brandKit.findFirst({ where: { tenantId, slug: uniqueSlug } })) {
      uniqueSlug = `${baseSlug}-${counter++}`;
    }

    // If marked as default, unset other defaults
    if (isDefault) {
      await (db as any).brandKit.updateMany({
        where: { tenantId, isDefault: true },
        data: { isDefault: false }
      });
    }

    const newBrandKit = await (db as any).brandKit.create({
      data: {
        tenantId,
        name: name.trim(),
        slug: uniqueSlug,
        description: description || null,
        isDefault: Boolean(isDefault),
        assets: safeAssets || {},
        colors: safeColors || {
          primary: '#4f46e5',
          secondary: '#0ea5e9',
          accent: '#6366f1',
          background: '#ffffff',
          surface: '#f8fafc',
          text: '#0f172a',
          muted: '#64748b',
          border: '#e2e8f0',
          chartPalette: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']
        },
        typography: typography || {
          headingFont: 'Plus Jakarta Sans',
          bodyFont: 'Inter',
          monoFont: 'JetBrains Mono',
          fontSizeScale: 'medium'
        },
        styling: styling || {
          borderRadius: '12px',
          buttonStyle: 'rounded',
          elevation: 'subtle',
          headerLayout: 'top_right',
          navLinkStyle: 'underline'
        },
        voiceAndTone: voiceAndTone || {},
        emailDefaults: emailDefaults || {},
        metadata: metadata || {}
      }
    });

    if (newBrandKit.isDefault) {
      await syncDefaultBrandToTenant(db, tenantId, newBrandKit);
    }

    await recordBrandAudit(db, req, tenantId, 'BRAND_KIT_CREATED', newBrandKit.id, undefined, { name: newBrandKit.name, slug: newBrandKit.slug, isDefault: newBrandKit.isDefault });
    emitTenantUpdate(tenantId, 'brand_updated', { id: newBrandKit.id, action: 'created', isDefault: newBrandKit.isDefault });

    res.status(201).json(newBrandKit);
  } catch (err: any) {
    console.error('[BrandKitsAPI] POST / Error:', err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to create brand. Please try again.' });
  }
});

// PUT /api/brand-kits/:id - Update brand kit
router.put('/:id', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId } = await getDbContext(req);
    const { id } = req.params;
    const {
      name,
      description,
      isDefault,
      assets,
      colors,
      typography,
      styling,
      voiceAndTone,
      emailDefaults,
      metadata
    } = req.body;

    const existing = await (db as any).brandKit.findFirst({
      where: { id, tenantId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Brand not found.' });
    }

    let safeAssets: Record<string, string> | undefined;
    let safeColors: any;
    try {
      safeAssets = sanitizeAssets(assets);
      safeColors = sanitizeColors(colors);
    } catch (validationErr: any) {
      return res.status(400).json({ error: validationErr.message });
    }

    if (isDefault && !existing.isDefault) {
      await (db as any).brandKit.updateMany({
        where: { tenantId, isDefault: true },
        data: { isDefault: false }
      });
    }

    const updated = await (db as any).brandKit.update({
      where: { id },
      data: {
        ...(name && typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(isDefault !== undefined ? { isDefault: Boolean(isDefault) } : {}),
        ...(safeAssets ? { assets: safeAssets } : {}),
        ...(safeColors ? { colors: safeColors } : {}),
        ...(typography ? { typography } : {}),
        ...(styling ? { styling } : {}),
        ...(voiceAndTone ? { voiceAndTone } : {}),
        ...(emailDefaults ? { emailDefaults } : {}),
        ...(metadata ? { metadata } : {})
      }
    });

    // If this is default, keep tenant.branding primary colors synced while preserving existing flags
    if (updated.isDefault) {
      await syncDefaultBrandToTenant(db, tenantId, updated);
    }

    await recordBrandAudit(
      db,
      req,
      tenantId,
      'BRAND_KIT_UPDATED',
      updated.id,
      { name: existing.name, isDefault: existing.isDefault, colors: existing.colors },
      { name: updated.name, isDefault: updated.isDefault, colors: updated.colors }
    );
    emitTenantUpdate(tenantId, 'brand_updated', { id: updated.id, action: 'updated', isDefault: updated.isDefault });

    res.json(updated);
  } catch (err: any) {
    console.error('[BrandKitsAPI] PUT /:id Error:', err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to save brand changes. Please try again.' });
  }
});

// POST /api/brand-kits/:id/set-default - Set as default
router.post('/:id/set-default', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId } = await getDbContext(req);
    const { id } = req.params;

    const existing = await (db as any).brandKit.findFirst({
      where: { id, tenantId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Brand not found.' });
    }

    await (db as any).brandKit.updateMany({
      where: { tenantId, isDefault: true },
      data: { isDefault: false }
    });

    const updated = await (db as any).brandKit.update({
      where: { id },
      data: { isDefault: true }
    });

    await syncDefaultBrandToTenant(db, tenantId, updated);

    await recordBrandAudit(db, req, tenantId, 'BRAND_KIT_SET_DEFAULT', updated.id, { isDefault: existing.isDefault }, { isDefault: true, name: updated.name });
    emitTenantUpdate(tenantId, 'brand_updated', { id: updated.id, action: 'set_default', isDefault: true });

    res.json(updated);
  } catch (err: any) {
    console.error('[BrandKitsAPI] set-default Error:', err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to set default brand.' });
  }
});

// DELETE /api/brand-kits/:id - Delete brand kit
router.delete('/:id', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId } = await getDbContext(req);
    const { id } = req.params;

    const brandKit = await (db as any).brandKit.findFirst({
      where: { id, tenantId }
    });

    if (!brandKit) {
      return res.status(404).json({ error: 'Brand not found.' });
    }

    const totalCount = await (db as any).brandKit.count({ where: { tenantId } });
    if (totalCount <= 1) {
      return res.status(400).json({ error: 'At least one brand is required for your organisation.' });
    }

    // If deleting the default, promote another brand kit to default
    if (brandKit.isDefault) {
      const nextBrand = await (db as any).brandKit.findFirst({
        where: { tenantId, id: { not: id } },
        orderBy: { createdAt: 'asc' }
      });
      if (nextBrand) {
        const promoted = await (db as any).brandKit.update({
          where: { id: nextBrand.id },
          data: { isDefault: true }
        });
        await syncDefaultBrandToTenant(db, tenantId, promoted);
      }
    }

    // Detach from tenant sites (strictly tenant-scoped)
    await (db as any).site.updateMany({
      where: { brandId: id, tenantId },
      data: { brandId: null }
    });

    // Archive snapshot into Recycling Bin for 30-day recovery before removing
    try {
      const trashModel = (db as any).recyclingBinItem || (globalPrisma as any).recyclingBinItem;
      if (trashModel) {
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        await trashModel.create({
          data: {
            tenantId,
            itemType: 'BRAND_KIT',
            itemId: brandKit.id,
            title: brandKit.name,
            subtitle: brandKit.description || 'Brand Kit',
            payload: brandKit as any,
            deletedBy: (req as any).user?.email || (req as any).user?.id || 'Admin',
            expiresAt,
          }
        });
      }
    } catch (trashErr: any) {
      console.warn('[BrandKitsAPI] Recycling Bin archive skipped:', trashErr?.message);
    }

    await (db as any).brandKit.delete({
      where: { id }
    });

    await recordBrandAudit(db, req, tenantId, 'BRAND_KIT_DELETED', id, { name: brandKit.name, slug: brandKit.slug, isDefault: brandKit.isDefault }, undefined);
    emitTenantUpdate(tenantId, 'brand_updated', { id, action: 'deleted' });
    emitTenantUpdate(tenantId, 'recycling_bin_updated', { action: 'add', itemType: 'BRAND_KIT', itemId: id });

    res.json({ success: true, message: 'Brand moved to Recycling Bin.' });
  } catch (err: any) {
    console.error('[BrandKitsAPI] DELETE /:id Error:', err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to delete brand.' });
  }
});

// POST /api/brand-kits/test-voice - Rewrite sample text using Brand Voice & Tone guidelines
router.post('/test-voice', async (req: TenantRequest, res: Response) => {
  try {
    const { db, tenantId } = await getDbContext(req);
    const { sampleText, brandName, tone, tagline, audiencePersona, prohibitedWords } = req.body || {};

    if (!sampleText || typeof sampleText !== 'string' || !sampleText.trim()) {
      return res.status(400).json({ error: 'Please enter a short sample sentence to test.' });
    }

    const wordsToAvoid: string[] = Array.isArray(prohibitedWords)
      ? prohibitedWords.map((w: any) => String(w).trim()).filter(Boolean)
      : [];

    const flaggedWords = wordsToAvoid.filter((w) =>
      new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(sampleText)
    );

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      try {
        await checkAIFeatureOrThrow(tenantId, (req as any).user?.uid, 'ai:brand_kit_generator', db);
        const ai = new GoogleGenAI({ apiKey });
        const prompt = `Rewrite the following message to strictly match this organisation's brand voice.
Brand Name: "${brandName || 'Our Organisation'}"
Tone of Voice: "${tone || 'Clear, warm, and professional'}"
Target Audience: "${audiencePersona || 'Customers and team members'}"
Tagline / Theme: "${tagline || ''}"
Prohibited Words (NEVER use these): ${wordsToAvoid.length > 0 ? wordsToAvoid.join(', ') : 'None'}

Original Message:
"""
${sampleText.trim().slice(0, 1000)}
"""

Return ONLY valid JSON:
{
  "rewritten": "The rewritten message in 1-3 crisp sentences",
  "notes": "One short sentence explaining what changed"
}`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: { responseMimeType: 'application/json' }
        });

        const parsed = JSON.parse(response.text || '{}');
        if (parsed.rewritten) {
          return res.json({
            rewritten: parsed.rewritten,
            notes: parsed.notes || `Rewritten in a ${tone || 'professional'} tone.`,
            flaggedWords,
            usedFallback: false
          });
        }
      } catch (aiErr) {
        console.warn('[BrandVoiceTest] AI fallback:', aiErr);
      }
    }

    // Clean deterministic fallback if AI is unavailable
    let cleaned = sampleText.trim();
    for (const w of flaggedWords) {
      cleaned = cleaned.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), '[removed]');
    }
    res.json({
      rewritten: cleaned,
      notes: flaggedWords.length > 0
        ? `AI is unavailable — flagged ${flaggedWords.length} avoided ${flaggedWords.length === 1 ? 'word' : 'words'}.`
        : 'AI is currently unavailable — no avoided words were detected in your sample.',
      flaggedWords,
      usedFallback: true
    });
  } catch (err: any) {
    console.error('[BrandKitsAPI] test-voice Error:', err);
    res.status(err.statusCode || 500).json({ error: 'Unable to test brand voice right now.' });
  }
});

// POST /api/brand-kits/generate-palette - AI Brand Kit generation
router.post('/generate-palette', async (req: TenantRequest, res: Response) => {
  try {
    const { prompt, industry, brandName } = req.body;
    const { db, tenantId } = await getDbContext(req);
    await checkAIFeatureOrThrow(tenantId, (req as any).user?.uid, 'ai:brand_kit_generator', db);

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const aiPrompt = `You are an expert brand designer and design system architect.
Generate a cohesive, accessible, professional design system and brand profile for:
Brand Name: "${brandName || 'Modern Brand'}"
Industry / Vibe: "${industry || 'Technology & Innovation'}"
Extra Context: "${prompt || 'Clean, sophisticated, modern enterprise aesthetic'}"

Return ONLY valid JSON with no markdown backticks, matching this exact JSON schema:
{
  "colors": {
    "primary": "#hexcode",
    "secondary": "#hexcode",
    "accent": "#hexcode",
    "background": "#ffffff",
    "surface": "#f8fafc",
    "text": "#0f172a",
    "muted": "#64748b",
    "border": "#e2e8f0",
    "success": "#10b981",
    "warning": "#f59e0b",
    "danger": "#ef4444",
    "info": "#0ea5e9",
    "dark": {
      "primary": "#hexcode_for_dark_mode",
      "background": "#18181b",
      "surface": "#09090b",
      "text": "#fafafa",
      "muted": "#a1a1aa",
      "border": "#27272a"
    },
    "chartPalette": ["#hex1", "#hex2", "#hex3", "#hex4", "#hex5", "#hex6"]
  },
  "typography": {
    "headingFont": "Plus Jakarta Sans | Outfit | Inter | DM Sans | Poppins | Space Grotesk",
    "bodyFont": "Inter | Plus Jakarta Sans | DM Sans | Roboto | Open Sans",
    "monoFont": "JetBrains Mono",
    "fontSizeScale": "compact | medium | spacious",
    "scale": {
      "h1": { "size": "28px", "weight": 800, "lineHeight": "1.2", "letterSpacing": "-0.02em", "transform": "none" },
      "h2": { "size": "20px", "weight": 700, "lineHeight": "1.3", "letterSpacing": "-0.01em", "transform": "none" },
      "h3": { "size": "15px", "weight": 600, "lineHeight": "1.4", "letterSpacing": "0em", "transform": "none" },
      "body": { "size": "13px", "weight": 400, "lineHeight": "1.6", "letterSpacing": "0em", "transform": "none" },
      "label": { "size": "11px", "weight": 600, "lineHeight": "1.3", "letterSpacing": "0.04em", "transform": "uppercase" }
    }
  },
  "styling": {
    "borderRadius": "4px | 12px | 20px",
    "buttonStyle": "square | rounded | pill",
    "buttonFill": "solid | soft | outline",
    "buttonUppercase": false,
    "inputStyle": "outlined | filled | underlined",
    "badgeStyle": "soft | solid | outline",
    "badgeShape": "pill | rounded",
    "tableStriping": "none | subtle",
    "elevation": "flat | subtle | elevated",
    "borderWeight": "subtle | defined",
    "themeMode": "light | dark | system",
    "headerLayout": "top_right | centered | minimal | full_banner",
    "headerSurface": "light | dark | primary",
    "navLinkStyle": "underline | pill | minimal",
    "loginLayout": "split | centered",
    "documentHeaderAlign": "split | left | centered"
  },
  "voiceAndTone": {
    "tone": "e.g. Modern & Confident",
    "boilerplate": "2-3 sentences company mission statement",
    "tagline": "Short memorable punchy tagline",
    "prohibitedWords": ["cheap", "disruptive", "synergy"],
    "audiencePersona": "Target customer summary"
  }
}`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: aiPrompt,
          config: {
            responseMimeType: 'application/json'
          }
        });

        const text = response.text || '';
        const parsed = JSON.parse(text);
        return res.json({ ...parsed, usedFallback: false });
      } catch (aiErr) {
        console.warn('[BrandKitAI] AI generation fallback:', aiErr);
      }
    }

    // Fallback curated palette generator
    const curatedThemes = [
      {
        colors: {
          primary: '#6366f1',
          secondary: '#06b6d4',
          accent: '#8b5cf6',
          background: '#ffffff',
          surface: '#f8fafc',
          text: '#0f172a',
          muted: '#64748b',
          border: '#e2e8f0',
          chartPalette: ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']
        },
        typography: {
          headingFont: 'Plus Jakarta Sans',
          bodyFont: 'Inter',
          monoFont: 'JetBrains Mono',
          fontSizeScale: 'medium'
        },
        styling: {
          borderRadius: '12px',
          buttonStyle: 'rounded',
          elevation: 'subtle'
        },
        voiceAndTone: {
          tone: 'Innovative & Visionary',
          boilerplate: 'Empowering teams with next-generation collaborative workflows and intelligent operations.',
          tagline: 'Intelligence Built In',
          prohibitedWords: ['legacy', 'slow', 'clunky'],
          audiencePersona: 'Modern tech teams, product managers, and scale-ups'
        }
      },
      {
        colors: {
          primary: '#0f766e',
          secondary: '#0284c7',
          accent: '#14b8a6',
          background: '#ffffff',
          surface: '#f0fdfa',
          text: '#134e4a',
          muted: '#5eead4',
          border: '#ccfbf1',
          chartPalette: ['#0f766e', '#14b8a6', '#0284c7', '#38bdf8', '#059669', '#34d399']
        },
        typography: {
          headingFont: 'Outfit',
          bodyFont: 'Inter',
          monoFont: 'JetBrains Mono',
          fontSizeScale: 'medium'
        },
        styling: {
          borderRadius: '16px',
          buttonStyle: 'pill',
          elevation: 'elevated'
        },
        voiceAndTone: {
          tone: 'Sustainable, Trustworthy & Direct',
          boilerplate: 'Building ethical and high-performance digital platforms for sustainable enterprise growth.',
          tagline: 'Smarter Systems. Better Outcomes.',
          prohibitedWords: ['complex', 'rigid'],
          audiencePersona: 'Enterprise executives, eco-conscious organizations'
        }
      }
    ];

    const pick = curatedThemes[Math.floor(Math.random() * curatedThemes.length)];
    res.json({ ...pick, usedFallback: true });
  } catch (err: any) {
    console.error('[BrandKitsAPI] AI Palette error:', err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to generate brand theme right now.' });
  }
});

// POST /api/brand-kits/generate-logo - AI Logo Mark Style & Parameter Recommendation
router.post('/generate-logo', async (req: TenantRequest, res: Response) => {
  try {
    const { prompt, brandName, industry } = req.body;
    const { db, tenantId } = await getDbContext(req);
    await checkAIFeatureOrThrow(tenantId, (req as any).user?.uid, 'ai:brand_kit_generator', db);

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const aiPrompt = `You are an expert identity and vector logo designer.
Given this brand context:
Brand Name: "${brandName || 'Brand'}"
Industry / Scope: "${industry || 'Technology'}"
User Prompt / Aesthetic: "${prompt || 'Modern, clean vector emblem'}"

Select the most suitable vector mark type and styling from this list:
Mark Types:
- "hexagon_shield" (Security, Enterprise, Cloud)
- "orbital_helix" (SaaS, Networks, Space, Connectivity)
- "prism_cube" (Data, Modular, Web3, Infrastructure)
- "wave_pulse" (Analytics, Audio, Media, Energy)
- "infinity_loop" (Continuity, DevOps, Automation)
- "stacked_layers" (Platform, Architecture, Cloud)
- "diamond_apex" (Finance, Luxury, Advisory)
- "constellation" (Collaboration, Graph, AI)
- "bio_leaf" (Health, Sustainability, Ecology)
- "cyber_spark" (Gaming, Creativity, Next-Gen AI)
- "quantum_core" (Deep Tech, Science, Crypto)
- "dynamic_wings" (Aviation, Logistics, Acceleration)
- "monogram_shield" (Classic Enterprise, Law, Security)
- "monogram_circle" (Modern Direct, Social, Minimal)
- "monogram_squircle" (Sleek App, Mobile, Developer)

Return ONLY a JSON object with this exact shape:
{
  "markType": "one of the above mark types",
  "layout": "horizontal | vertical | mark_only | wordmark_only",
  "tagline": "Short 2-4 word memorable tagline",
  "fontFamily": "Plus Jakarta Sans | Outfit | Space Grotesk | Inter | JetBrains Mono",
  "rationale": "Brief 1-sentence design rationale"
}`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: aiPrompt,
          config: {
            responseMimeType: 'application/json'
          }
        });

        const text = response.text || '';
        const parsed = JSON.parse(text);
        return res.json({ ...parsed, usedFallback: false });
      } catch (aiErr) {
        console.warn('[BrandKitAI] AI logo recommendation fallback:', aiErr);
      }
    }

    // Fallback
    res.json({
      markType: 'hexagon_shield',
      layout: 'horizontal',
      tagline: 'Platform Excellence',
      fontFamily: 'Plus Jakarta Sans',
      rationale: 'Applied a clean geometric shield preset while AI is unavailable.',
      usedFallback: true
    });
  } catch (err: any) {
    console.error('[BrandKitsAPI] AI Logo generation error:', err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to generate logo recommendation right now.' });
  }
});

export default router;
