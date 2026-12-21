/**
 * Server-side Content Studio rendering engine.
 * Compiles structured ContentBlock[] (or legacy HTML) with:
 * - Conditional block visibility rules (AND/OR)
 * - Merge pipes ({{field | currency:'USD'}}, date, uppercase, lowercase, capitalize, default, percent, number, trim)
 * - Repeater sections ([[REPEAT items]]...[[ENDREPEAT]]) and legacy [[IF field]]...[[ENDIF]]
 * - Brand Kit styling (logo, primary/secondary colors, watermark, footer)
 * - XSS-safe HTML escaping for merged values
 */

export interface RenderBrandKit {
  id?: string;
  name?: string;
  colors?: {
    primary?: string;
    secondary?: string;
    accent?: string;
    background?: string;
    text?: string;
  };
  assets?: {
    logoLight?: string;
    logoDark?: string;
    documentBanner?: string;
    watermark?: string;
  };
  styling?: {
    documentHeaderAlign?: 'left' | 'center' | 'right';
    documentWatermarkText?: string;
    documentFooterText?: string;
  };
}

export interface ServerRenderOptions {
  data?: Record<string, any>;
  evaluateConditions?: boolean;
  brandKit?: RenderBrandKit | null;
  globalFont?: string;
  escapeMergedValues?: boolean;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getNestedValue(obj: Record<string, any> | undefined, path: string): any {
  if (!obj || !path) return undefined;
  if (obj[path] !== undefined) return obj[path];
  const parts = path.split('.');
  let current: any = obj;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    current = current[part];
  }
  return current;
}

export function evaluateBlockConditions(condition: any, data: Record<string, any> = {}): boolean {
  if (!condition || condition.enabled === false) return true;
  const rules: any[] = [];
  if (Array.isArray(condition.rules) && condition.rules.length > 0) {
    rules.push(...condition.rules);
  } else if (condition.field) {
    rules.push({
      field: condition.field,
      operator: condition.operator || 'equals',
      value: condition.value || '',
    });
  }
  if (rules.length === 0) return true;

  const results = rules.map((rule) => {
    const rawVal = getNestedValue(data, rule.field);
    const fieldVal = rawVal !== undefined && rawVal !== null ? String(rawVal).trim() : '';
    const targetVal = String(rule.value ?? '').trim();

    switch (rule.operator) {
      case 'equals':
        return fieldVal.toLowerCase() === targetVal.toLowerCase();
      case 'not_equals':
        return fieldVal.toLowerCase() !== targetVal.toLowerCase();
      case 'contains':
        return fieldVal.toLowerCase().includes(targetVal.toLowerCase());
      case 'not_contains':
        return !fieldVal.toLowerCase().includes(targetVal.toLowerCase());
      case 'greater_than': {
        const numA = parseFloat(fieldVal.replace(/[^0-9.-]+/g, ''));
        const numB = parseFloat(targetVal.replace(/[^0-9.-]+/g, ''));
        return !isNaN(numA) && !isNaN(numB) && numA > numB;
      }
      case 'less_than': {
        const numA = parseFloat(fieldVal.replace(/[^0-9.-]+/g, ''));
        const numB = parseFloat(targetVal.replace(/[^0-9.-]+/g, ''));
        return !isNaN(numA) && !isNaN(numB) && numA < numB;
      }
      case 'is_empty':
        return fieldVal === '';
      case 'is_not_empty':
        return fieldVal !== '';
      default:
        return true;
    }
  });

  return condition.conjunction === 'OR' ? results.some(Boolean) : results.every(Boolean);
}

export function formatPipeValue(val: any, pipeStr: string): string {
  const parts = pipeStr.split(':').map((s) => s.trim().replace(/^['"]|['"]$/g, ''));
  const pipeName = parts[0]?.toLowerCase();
  const pipeArg = parts[1];
  const strVal = val !== undefined && val !== null ? String(val) : '';

  switch (pipeName) {
    case 'currency': {
      const num = parseFloat(strVal.replace(/[^0-9.-]+/g, ''));
      if (isNaN(num)) return strVal || '$0.00';
      const currencyCode = pipeArg || 'USD';
      try {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: currencyCode }).format(num);
      } catch {
        return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
    }
    case 'number': {
      const num = parseFloat(strVal.replace(/[^0-9.-]+/g, ''));
      if (isNaN(num)) return strVal;
      const decimals = pipeArg ? parseInt(pipeArg, 10) : 2;
      return num.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }
    case 'percent': {
      const num = parseFloat(strVal.replace(/[^0-9.-]+/g, ''));
      if (isNaN(num)) return strVal;
      return `${(num > 1 ? num : num * 100).toFixed(1)}%`;
    }
    case 'date': {
      if (!strVal) return '';
      const d = new Date(strVal);
      if (isNaN(d.getTime())) return strVal;
      if (pipeArg?.toLowerCase().includes('short')) {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
      return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    }
    case 'uppercase':
      return strVal.toUpperCase();
    case 'lowercase':
      return strVal.toLowerCase();
    case 'capitalize':
      return strVal.replace(/\b\w/g, (l) => l.toUpperCase());
    case 'default':
    case 'fallback':
      return strVal.trim() ? strVal : pipeArg || '';
    case 'trim':
      return strVal.trim();
    default:
      return strVal;
  }
}

export function evaluateMergePipes(
  rawText: string,
  data: Record<string, any> = {},
  escapeValues = true
): string {
  if (!rawText) return '';

  // Legacy [[IF field]]...[[ENDIF]]
  let resolved = rawText.replace(/\[\[IF\s+([\w.]+)\]\]([\s\S]*?)\[\[ENDIF\]\]/gi, (_m, field, inner) => {
    const val = getNestedValue(data, field);
    return val ? inner : '';
  });

  // Repeater blocks [[REPEAT collection]]...[[ENDREPEAT]]
  resolved = resolved.replace(/\[\[REPEAT\s+([\w.]+)\]\]([\s\S]*?)\[\[ENDREPEAT\]\]/gi, (_m, collectionKey, blockContent) => {
    const items = getNestedValue(data, collectionKey);
    if (!Array.isArray(items) || items.length === 0) return '';
    return items
      .map((item) => {
        const itemObj = typeof item === 'object' && item !== null ? { ...data, ...item } : { ...data, item };
        return evaluateMergePipes(blockContent, itemObj, escapeValues);
      })
      .join('');
  });

  // {{field | pipe1:arg | pipe2}}
  resolved = resolved.replace(/\{\{\s*([a-zA-Z0-9_.-]+)(\s*\|[^}]+)?\s*\}\}/g, (_m, fieldKey, pipeChain) => {
    let val = getNestedValue(data, fieldKey);
    if (val === undefined || val === null) {
      val = '';
    } else if (typeof val === 'object' && !(val instanceof Date)) {
      val = JSON.stringify(val);
    }

    if (pipeChain) {
      const pipes = pipeChain
        .split('|')
        .map((p: string) => p.trim())
        .filter(Boolean);
      for (const pipe of pipes) {
        val = formatPipeValue(val, pipe);
      }
    }

    const out = String(val);
    return escapeValues ? escapeHtml(out) : out;
  });

  return resolved;
}

export function compileBlocksToHtmlServer(blocks: any[], options: ServerRenderOptions = {}): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return '';
  const data = options.data || {};
  const evaluateConditions = options.evaluateConditions !== false;
  const escapeValues = options.escapeMergedValues !== false;
  const brandPrimary = options.brandKit?.colors?.primary || '#4f46e5';
  const globalFont = options.globalFont || 'Inter, -apple-system, BlinkMacSystemFont, sans-serif';

  const activeBlocks = evaluateConditions
    ? blocks.filter((b) => evaluateBlockConditions(b?.conditions, data))
    : blocks;

  const parts = activeBlocks.map((block) => {
    const s = block?.styles || {};
    const d = block?.data || {};
    const font = s.fontFamily || globalFont;
    const align = s.align || 'left';
    const color = s.textColor || 'inherit';
    let html = '';

    switch (block?.type) {
      case 'heading': {
        const tag = ['h1', 'h2', 'h3'].includes(d.level) ? d.level : 'h2';
        const size = s.fontSize || (tag === 'h1' ? '28px' : tag === 'h3' ? '18px' : '22px');
        const weight = s.fontWeight || '700';
        html = `<${tag} style="font-family: ${font}; font-size: ${size}; font-weight: ${weight}; text-align: ${align}; color: ${color}; margin: 16px 0 8px 0; line-height: 1.3;">${d.text || ''}</${tag}>`;
        break;
      }
      case 'text': {
        html = `<div style="font-family: ${font}; font-size: ${s.fontSize || '14px'}; line-height: ${s.lineHeight || '1.6'}; text-align: ${align}; color: ${color}; margin: 8px 0;">${d.html || ''}</div>`;
        break;
      }
      case 'letterhead': {
        const accent = d.accentColor || brandPrimary;
        const logoUrl = d.logoUrl || options.brandKit?.assets?.logoLight || '';
        const logoHtml = logoUrl
          ? `<img src="${logoUrl}" alt="Logo" style="height: 36px; width: auto; object-fit: contain; margin-right: 12px;" />`
          : '';
        html = `<table style="width: 100%; border-collapse: collapse; border-bottom: 2px solid ${accent}; padding-bottom: 16px; margin-bottom: 24px; font-family: ${font};">
  <tr>
    <td style="vertical-align: middle;">
      <div style="display: flex; align-items: center;">
        ${logoHtml}
        <div>
          <h1 style="margin: 0; font-size: 22px; color: #18181b; font-weight: 800; letter-spacing: -0.02em;">${d.companyName || options.brandKit?.name || '{{tenant_name}}'}</h1>
          <p style="margin: 2px 0 0 0; font-size: 11px; color: #64748b;">${d.subtitle || 'Official Communications'}</p>
        </div>
      </div>
    </td>
    <td style="text-align: right; vertical-align: middle; font-size: 11px; color: #64748b;">
      <p style="margin: 0;">Date: <strong>${d.dateTag || '{{today_date}}'}</strong></p>
      <p style="margin: 2px 0 0 0;">Ref: <strong>${d.refTag || 'DOC-{{record_id}}'}</strong></p>
    </td>
  </tr>
</table>`;
        break;
      }
      case 'signature_block': {
        html = `<table style="width: 100%; border: none; margin-top: 40px; margin-bottom: 20px; font-family: ${font}; font-size: 13px;">
  <tr>
    <td style="width: 50%; vertical-align: top; padding-right: 20px;">
      <p style="margin-bottom: 40px; color: #475569;">Sincerely,</p>
      <div style="border-top: 1px solid #334155; padding-top: 6px;">
        <p style="margin: 0; font-weight: 700; color: #0f172a;">${d.disclosingName || '{{tenant_signer_name}}'}</p>
        <p style="margin: 0; font-size: 11px; color: #64748b;">${d.disclosingSubtitle || '{{tenant_signer_title}}'}</p>
        <p style="margin: 2px 0 0 0; font-size: 10px; color: #94a3b8;">${d.disclosingTitle || 'Authorized Signature'}</p>
      </div>
    </td>
    <td style="width: 50%; vertical-align: top; padding-left: 20px;">
      <p style="margin-bottom: 40px; color: #475569;">Acknowledged & Accepted By:</p>
      <div style="border-top: 1px solid #334155; padding-top: 6px;">
        <p style="margin: 0; font-weight: 700; color: #0f172a;">${d.receivingName || '{{recipient_name}}'}</p>
        <p style="margin: 0; font-size: 11px; color: #64748b;">${d.receivingSubtitle || 'Date: ________________________'}</p>
        <p style="margin: 2px 0 0 0; font-size: 10px; color: #94a3b8;">${d.receivingTitle || 'Authorized Signature'}</p>
      </div>
    </td>
  </tr>
</table>`;
        break;
      }
      case 'table_repeater': {
        const cols = Array.isArray(d.columns) ? d.columns : [];
        const headers = cols
          .map(
            (c: any) =>
              `<th style="padding: 10px; text-align: ${c.align || 'left'}; width: ${c.width || 'auto'}; font-weight: 700; color: #475569;">${c.title || c.key}</th>`
          )
          .join('');
        const cells = cols
          .map((c: any) => `<td style="padding: 10px; text-align: ${c.align || 'left'};">{{${c.key}}}</td>`)
          .join('');
        html = `<table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 13px; font-family: ${font};">
  <thead><tr style="background: #f8fafc; border-bottom: 2px solid #e2e8f0;">${headers}</tr></thead>
  <tbody>[[REPEAT ${d.collection || 'items'}]]<tr style="border-bottom: 1px solid #f1f5f9;">${cells}</tr>[[ENDREPEAT]]</tbody>
</table>`;
        break;
      }
      case 'callout': {
        html = `<div style="padding: 16px 20px; background: ${s.bgColor || '#eff6ff'}; border-left: 4px solid ${s.borderColor || brandPrimary}; border-radius: ${s.borderRadius || '0 10px 10px 0'}; margin: 18px 0; color: ${s.textColor || '#1e40af'}; font-family: ${font};">
  <p style="margin: 0; font-weight: 700; font-size: 14px;">${d.title || 'Important Notice'}</p>
  <p style="margin: 4px 0 0 0; font-size: 13px; line-height: 1.5;">${d.message || ''}</p>
</div>`;
        break;
      }
      case 'hero_banner': {
        const bg = s.bgColor || brandPrimary;
        html = `<div style="background: ${bg}; padding: ${s.padding || '36px 24px'}; border-radius: ${s.borderRadius || '16px'}; text-align: ${align}; color: ${s.textColor || '#ffffff'}; margin-bottom: 20px; font-family: ${font};">
  <h1 style="margin: 0; font-size: 24px; font-weight: 800;">${d.title || ''}</h1>
  <p style="margin: 8px 0 0 0; font-size: 14px; opacity: 0.9;">${d.subtitle || ''}</p>
  ${d.buttonText ? `<div style="margin-top: 20px;"><a href="${d.buttonUrl || '#'}" style="background: #ffffff; color: ${bg}; padding: 10px 24px; border-radius: 8px; font-weight: 700; text-decoration: none; display: inline-block; font-size: 13px;">${d.buttonText}</a></div>` : ''}
</div>`;
        break;
      }
      case 'grid_2col': {
        const bg = s.bgColor || '#f4f4f5';
        html = `<table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-family: ${font}; font-size: 13px;">
  <tr>
    <td style="width: 50%; padding: 14px; background: ${bg}; border-radius: 10px 0 0 10px; vertical-align: top; border-right: 1px solid #e4e4e7;">
      <p style="margin: 0; font-size: 11px; font-weight: 700; color: #71717a; text-transform: uppercase;">${d.col1Title || 'Column 1'}</p>
      <div style="margin: 6px 0 0 0; line-height: 1.5; white-space: pre-line; color: #18181b;">${d.col1Content || ''}</div>
    </td>
    <td style="width: 50%; padding: 14px; background: ${bg}; border-radius: 0 10px 10px 0; vertical-align: top;">
      <p style="margin: 0; font-size: 11px; font-weight: 700; color: #71717a; text-transform: uppercase;">${d.col2Title || 'Column 2'}</p>
      <div style="margin: 6px 0 0 0; line-height: 1.5; white-space: pre-line; color: #18181b;">${d.col2Content || ''}</div>
    </td>
  </tr>
</table>`;
        break;
      }
      case 'button': {
        html = `<div style="margin: 24px 0; text-align: ${align}; font-family: ${font};">
  <a href="${d.url || '#'}" style="background: ${s.bgColor || brandPrimary}; color: ${s.textColor || '#ffffff'}; padding: ${s.padding || '12px 28px'}; border-radius: ${s.borderRadius || '8px'}; font-weight: 700; text-decoration: none; display: inline-block; font-size: 14px;">${d.text || 'Action Button'}</a>
</div>`;
        break;
      }
      case 'divider': {
        html = `<hr style="border: none; border-top: 1px ${d.style || 'solid'} ${s.borderColor || '#e4e4e7'}; margin: 24px 0;" />`;
        break;
      }
      case 'spacer': {
        html = `<div style="height: ${Number(d.height) || 24}px;"></div>`;
        break;
      }
      case 'page_break': {
        html = `<div style="page-break-after: always; break-after: page; height: 0; margin: 0;"></div>`;
        break;
      }
      case 'image': {
        if (d.url) {
          html = `<div style="margin: 16px 0; text-align: ${align}; font-family: ${font};">
  <img src="${d.url}" alt="${escapeHtml(String(d.alt || ''))}" style="max-width: ${d.width || '100%'}; height: auto; border-radius: ${s.borderRadius || '8px'}; display: inline-block;" />
  ${d.caption ? `<p style="margin: 6px 0 0 0; font-size: 11px; color: #71717a;">${d.caption}</p>` : ''}
</div>`;
        }
        break;
      }
      case 'quote': {
        html = `<blockquote style="border-left: 3px solid ${s.borderColor || brandPrimary}; padding: 8px 16px; margin: 16px 0; font-style: italic; color: ${s.textColor || '#475569'}; font-family: ${font};">
  <p style="margin: 0; font-size: 15px;">"${d.text || ''}"</p>
  ${d.author ? `<footer style="margin-top: 4px; font-size: 12px; font-weight: 600; color: #64748b;">— ${d.author}</footer>` : ''}
</blockquote>`;
        break;
      }
      case 'code': {
        html = `<pre style="background: ${s.bgColor || '#18181b'}; color: ${s.textColor || '#a5b4fc'}; padding: 14px; border-radius: 10px; font-family: monospace; font-size: 12px; overflow-x: auto; margin: 16px 0;"><code>${escapeHtml(String(d.code || ''))}</code></pre>`;
        break;
      }
      case 'global_metric': {
        const cfg = d.metricConfig || { kpiId: d.kpiId || '' };
        const kpiId = cfg.kpiId || d.kpiId || '';
        const snap = data?.kpiSnapshots?.[kpiId];
        const title = cfg.titleOverride || snap?.definition?.name || 'Metric';
        const value = snap?.result?.formattedValue || (kpiId ? `{{kpi.${kpiId}.value}}` : '—');
        html = `<div style="border: 1px solid #e4e4e7; border-radius: 14px; padding: 16px 20px; margin: 14px 0; background: #ffffff; font-family: ${font};">
  <div style="font-size: 12px; font-weight: 600; color: #52525b; text-transform: uppercase;">${title}</div>
  <div style="font-size: 28px; font-weight: 800; color: #18181b; margin-top: 6px;">${value}</div>
</div>`;
        break;
      }
      default:
        html = '';
    }

    return html ? evaluateMergePipes(html, data, escapeValues) : '';
  });

  const footerText = options.brandKit?.styling?.documentFooterText;
  const footerHtml = footerText
    ? `<div style="margin-top: 32px; padding-top: 12px; border-top: 1px solid #e4e4e7; font-size: 11px; color: #71717a; text-align: center;">${evaluateMergePipes(footerText, data, escapeValues)}</div>`
    : '';

  return `<div style="font-family: ${globalFont};">${parts.filter(Boolean).join('\n')}${footerHtml}</div>`;
}

export function renderTemplateServer(
  template: {
    content?: string;
    blocks?: any;
    metadata?: any;
    fontFamily?: string | null;
    type?: string;
  },
  options: ServerRenderOptions = {}
): { html: string; text: string; subject?: string } {
  const data = options.data || {};
  const blocks = Array.isArray(template.blocks) ? template.blocks : null;

  const html =
    blocks && blocks.length > 0
      ? compileBlocksToHtmlServer(blocks, {
          ...options,
          globalFont: options.globalFont || template.fontFamily || undefined,
        })
      : evaluateMergePipes(template.content || '', data, options.escapeMergedValues !== false);

  const text = html.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
  const rawSubject = template.metadata?.subject;
  const subject = rawSubject ? evaluateMergePipes(String(rawSubject), data, false) : undefined;

  return { html, text, subject };
}
