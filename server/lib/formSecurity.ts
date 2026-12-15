import crypto from 'crypto';

const PREFILL_SECRET =
  process.env.FORM_PREFILL_SECRET ||
  process.env.JWT_SECRET ||
  'aurora-dev-form-prefill-secret-change-in-prod';

// Sliding-window per-form IP rate limiter
const formRateBuckets = new Map<string, number[]>();

export function checkPerFormRateLimit(
  formId: string,
  ip: string,
  maxPerHour: number = 60
): { allowed: boolean; remaining: number; resetAt: number } {
  const limit = Math.max(1, Math.min(10000, Number(maxPerHour) || 60));
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const key = `${formId}:${ip || 'unknown'}`;
  const existing = (formRateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);

  if (existing.length >= limit) {
    const oldest = existing[0] || now;
    formRateBuckets.set(key, existing);
    return { allowed: false, remaining: 0, resetAt: oldest + windowMs };
  }

  existing.push(now);
  formRateBuckets.set(key, existing);

  // Opportunistic cleanup to prevent unbounded memory growth
  if (formRateBuckets.size > 5000) {
    for (const [k, list] of formRateBuckets.entries()) {
      const fresh = list.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) formRateBuckets.delete(k);
      else formRateBuckets.set(k, fresh);
    }
  }

  return { allowed: true, remaining: Math.max(0, limit - existing.length), resetAt: now + windowMs };
}

/**
 * Generates a cryptographically strong resume token for saved form drafts.
 */
export function generateDraftToken(): string {
  return `drf_${crypto.randomBytes(24).toString('base64url')}`;
}

export interface FormPrefillTokenPayload {
  tenantId: string;
  formId: string;
  recordId?: string;
  partyId?: string;
  prefillData?: Record<string, any>;
  allowRecordUpdate?: boolean;
  exp: number;
}

/**
 * Mints a signed, expiring HMAC-SHA256 prefill token for secure public/portal form hydration.
 */
export function signPrefillToken(
  payload: Omit<FormPrefillTokenPayload, 'exp'>,
  ttlSeconds: number = 7 * 24 * 60 * 60
): string {
  const boundedTtl = Math.max(60, Math.min(30 * 24 * 60 * 60, Number(ttlSeconds) || 86400));
  const fullPayload: FormPrefillTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + boundedTtl,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', PREFILL_SECRET).update(encoded).digest('base64url');
  return `apf_${encoded}.${sig}`;
}

/**
 * Verifies a signed prefill token and checks expiration and formId binding.
 */
export function verifyPrefillToken(
  token: string,
  expectedFormId?: string
): FormPrefillTokenPayload | null {
  if (!token || typeof token !== 'string' || !token.startsWith('apf_')) return null;
  const body = token.slice(4);
  const dotIdx = body.lastIndexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = body.slice(0, dotIdx);
  const providedSig = body.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac('sha256', PREFILL_SECRET).update(encoded).digest('base64url');

  const bufA = Buffer.from(providedSig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as FormPrefillTokenPayload;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (expectedFormId && parsed.formId !== expectedFormId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Enforces that a form is published and explicitly enabled for public/portal access.
 */
export function isFormPubliclyAccessible(formRow: any, formatted: any): boolean {
  const status = String(formRow?.status || formatted?.status || 'PUBLISHED').toUpperCase();
  if (status !== 'PUBLISHED') return false;

  const publicEnabledExplicit = formatted?.settings?.publicAccess?.enabled;
  if (publicEnabledExplicit === false) return false;
  if (publicEnabledExplicit === true) return true;

  const usage = String(formatted?.usage || 'workspace_create').toLowerCase();
  return usage === 'public_link' || usage === 'portal_site';
}

/**
 * Strips internal/sensitive configuration and runtime drafts before returning a form publicly.
 */
export function sanitizePublicFormResponse(formatted: any, moduleData: any) {
  const { _drafts: _ignoredDrafts, ...safeFormBase } = formatted || {};
  const rawSettings = (safeFormBase.settings && typeof safeFormBase.settings === 'object')
    ? { ...safeFormBase.settings }
    : {};

  if (rawSettings.postSubmit && typeof rawSettings.postSubmit === 'object') {
    const {
      webhookUrl: _wh,
      notifyEmails: _ne,
      connectorActionId: _ca,
      connectorId: _ci,
      connectorActionConfig: _cac,
      ...safePostSubmit
    } = rawSettings.postSubmit;
    rawSettings.postSubmit = safePostSubmit;
  }

  // Strip _drafts if nested inside schema as well
  let safeSchema = safeFormBase.schema;
  if (safeSchema && typeof safeSchema === 'object') {
    const { _drafts: _nestedDrafts, ...restSchema } = safeSchema;
    safeSchema = restSchema;
  }

  const modConfig = (moduleData?.config || {}) as any;

  return {
    form: {
      ...safeFormBase,
      ...(safeSchema ? { schema: safeSchema } : {}),
      settings: rawSettings,
    },
    module: moduleData
      ? {
          id: moduleData.id,
          name: moduleData.name,
          description: modConfig.description || '',
          layout: modConfig.layout || [],
          tabs: modConfig.tabs || [],
        }
      : null,
  };
}

/**
 * Optional Cloudflare Turnstile verification when enabled on a form and TURNSTILE_SECRET_KEY is configured.
 */
export async function verifyTurnstileIfRequired(
  formatted: any,
  captchaToken?: string,
  remoteIp?: string
): Promise<{ valid: boolean; error?: string }> {
  const enableCaptcha = Boolean(formatted?.settings?.publicAccess?.enableCaptcha);
  const secretKey = process.env.TURNSTILE_SECRET_KEY;
  if (!enableCaptcha || !secretKey) {
    return { valid: true };
  }
  if (!captchaToken || typeof captchaToken !== 'string') {
    return { valid: false, error: 'Please complete the human verification check before submitting.' };
  }
  try {
    const body = new URLSearchParams();
    body.set('secret', secretKey);
    body.set('response', captchaToken);
    if (remoteIp) body.set('remoteip', remoteIp);
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const json = (await resp.json()) as any;
    if (!json?.success) {
      return { valid: false, error: 'Human verification failed. Please try again.' };
    }
    return { valid: true };
  } catch (err: any) {
    console.warn('[FormSecurity] Turnstile verification network warning:', err?.message || err);
    return { valid: false, error: 'Unable to verify anti-spam challenge. Please try again.' };
  }
}

export interface FormFieldValidationError {
  fieldId: string;
  label: string;
  message: string;
  code: string;
}

/**
 * Authoritative server-side field validation against a canonical FormConfig.
 */
export function validateFormSubmissionPayload(
  formatted: any,
  data: Record<string, any>
): FormFieldValidationError[] {
  const errors: FormFieldValidationError[] = [];
  const safeData = data && typeof data === 'object' ? data : {};

  // Collect all active field placements across top-level fields and steps
  const placements: any[] = [];
  if (Array.isArray(formatted?.steps) && formatted.steps.length > 0 && formatted.isMultistep) {
    for (const step of formatted.steps) {
      if (Array.isArray(step?.fields)) {
        placements.push(...step.fields);
      }
    }
  }
  if (placements.length === 0 && Array.isArray(formatted?.fields)) {
    placements.push(...formatted.fields);
  }

  const customFieldsById = new Map<string, any>();
  if (Array.isArray(formatted?.customFields)) {
    for (const cf of formatted.customFields) {
      if (cf?.id) customFieldsById.set(cf.id, cf);
    }
  }

  for (const p of placements) {
    if (!p || !p.id) continue;
    const cf = customFieldsById.get(p.id);
    const fieldType = String(p.type || cf?.type || 'text').toLowerCase();
    // Skip visual-only blocks
    if (['heading', 'paragraph', 'divider', 'spacer', 'banner', 'image', 'section'].includes(fieldType)) {
      continue;
    }

    const label = p.labelOverride || p.label || cf?.label || p.id;
    const val = safeData[p.id];
    const isEmpty =
      val === undefined ||
      val === null ||
      (typeof val === 'string' && val.trim() === '') ||
      (Array.isArray(val) && val.length === 0);

    const isRequired = Boolean(p.requiredOverride ?? p.required ?? cf?.required);
    if (isRequired && isEmpty) {
      errors.push({
        fieldId: p.id,
        label,
        code: 'REQUIRED',
        message: p.validation?.errorMessage || `${label} is required.`,
      });
      continue;
    }

    if (isEmpty) continue;

    const rules = p.validation || cf?.validation || {};
    const strVal = typeof val === 'string' ? val : String(val);

    if (fieldType === 'email') {
      const emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRx.test(strVal.trim())) {
        errors.push({
          fieldId: p.id,
          label,
          code: 'INVALID_EMAIL',
          message: rules.errorMessage || `${label} must be a valid email address.`,
        });
      }
    }

    if (fieldType === 'url') {
      try {
        const u = new URL(strVal.trim());
        if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Invalid protocol');
      } catch {
        errors.push({
          fieldId: p.id,
          label,
          code: 'INVALID_URL',
          message: rules.errorMessage || `${label} must be a valid http(s) URL.`,
        });
      }
    }

    if (fieldType === 'number' || fieldType === 'currency' || fieldType === 'percentage') {
      const numVal = Number(val);
      if (Number.isNaN(numVal)) {
        errors.push({
          fieldId: p.id,
          label,
          code: 'INVALID_NUMBER',
          message: rules.errorMessage || `${label} must be a valid number.`,
        });
      } else {
        if (rules.min !== undefined && rules.min !== null && rules.min !== '' && numVal < Number(rules.min)) {
          errors.push({
            fieldId: p.id,
            label,
            code: 'MIN_VALUE',
            message: rules.errorMessage || `${label} must be at least ${rules.min}.`,
          });
        }
        if (rules.max !== undefined && rules.max !== null && rules.max !== '' && numVal > Number(rules.max)) {
          errors.push({
            fieldId: p.id,
            label,
            code: 'MAX_VALUE',
            message: rules.errorMessage || `${label} must be at most ${rules.max}.`,
          });
        }
      }
    }

    if (typeof val === 'string') {
      if (rules.minLength !== undefined && rules.minLength !== null && rules.minLength !== '' && val.length < Number(rules.minLength)) {
        errors.push({
          fieldId: p.id,
          label,
          code: 'MIN_LENGTH',
          message: rules.errorMessage || `${label} must be at least ${rules.minLength} characters.`,
        });
      }
      if (rules.maxLength !== undefined && rules.maxLength !== null && rules.maxLength !== '' && val.length > Number(rules.maxLength)) {
        errors.push({
          fieldId: p.id,
          label,
          code: 'MAX_LENGTH',
          message: rules.errorMessage || `${label} must be no more than ${rules.maxLength} characters.`,
        });
      }
      if (rules.pattern && typeof rules.pattern === 'string') {
        try {
          const rx = new RegExp(rules.pattern);
          if (!rx.test(val)) {
            errors.push({
              fieldId: p.id,
              label,
              code: 'PATTERN_MISMATCH',
              message: rules.errorMessage || `${label} does not match the required format.`,
            });
          }
        } catch {
          // Ignore malformed regex pattern
        }
      }
    }
  }

  return errors;
}

/**
 * Escapes a CSV cell value and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvFormulaCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
