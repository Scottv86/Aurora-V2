import { Node, Edge } from '@xyflow/react';

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(str: string, max: number): string {
  if (!str) return '';
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

const ZONE_FILL: Record<string, { fill: string; stroke: string; dash: string }> = {
  external_in: { fill: '#f0f9ff', stroke: '#7dd3fc', dash: '6 4' },
  internal: { fill: '#eef2ff', stroke: '#818cf8', dash: '' },
  external_out: { fill: '#ecfdf5', stroke: '#6ee7b7', dash: '6 4' },
};

const STATUS_HEX: Record<string, string> = {
  active: '#10b981',
  inactive: '#a1a1aa',
  warning: '#f59e0b',
  error: '#f43f5e',
};

/**
 * Generates a clean, self-contained vector SVG of the current System Map layout.
 * Zero external dependencies, crisp typography, and reliable PNG rasterization.
 */
export function buildSystemMapSvg(
  nodes: Node[],
  edges: Edge[],
  title: string
): { svg: string; width: number; height: number } {
  // Compute absolute positions (taking parentId zone offsets into account)
  const zonePos = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (const n of nodes) {
    if (n.type === 'zoneGroup') {
      zonePos.set(n.id, {
        x: n.position.x,
        y: n.position.y,
        w: Number(n.style?.width || 320),
        h: Number(n.style?.height || 260),
      });
    }
  }

  const absBoxes = new Map<string, { x: number; y: number; w: number; h: number }>();
  let maxX = 800;
  let maxY = 500;

  for (const n of nodes) {
    const parent = n.parentId ? zonePos.get(n.parentId) : null;
    const x = n.position.x + (parent ? parent.x : 0);
    const y = n.position.y + (parent ? parent.y : 0);
    const w = Number(n.style?.width || (n.type === 'erdTable' ? 270 : 248));
    const h = Number(n.style?.height || (n.type === 'zoneGroup' ? 260 : 92));
    absBoxes.set(n.id, { x, y, w, h });
    if (x + w + 60 > maxX) maxX = x + w + 60;
    if (y + h + 80 > maxY) maxY = y + h + 80;
  }

  const headerOffset = 56;
  const totalW = Math.ceil(maxX);
  const totalH = Math.ceil(maxY + headerOffset);

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" font-family="Inter, system-ui, -apple-system, sans-serif">`
  );
  parts.push(`<rect width="100%" height="100%" fill="#fafafa" />`);

  // Title banner
  parts.push(
    `<text x="40" y="34" font-size="18" font-weight="700" fill="#18181b">${escapeXml(title)}</text>`
  );
  parts.push(
    `<text x="40" y="52" font-size="11" fill="#71717a">Generated from Aurora System Map · ${new Date().toLocaleDateString()}</text>`
  );

  // 1. Zones
  for (const n of nodes) {
    if (n.type !== 'zoneGroup') continue;
    const box = absBoxes.get(n.id)!;
    const data = n.data as any;
    const style = ZONE_FILL[data?.variant] || ZONE_FILL.internal;
    const y = box.y + headerOffset;
    parts.push(
      `<rect x="${box.x}" y="${y}" width="${box.w}" height="${box.h}" rx="20" fill="${style.fill}" stroke="${style.stroke}" stroke-width="2" ${style.dash ? `stroke-dasharray="${style.dash}"` : ''} />`
    );
    parts.push(
      `<text x="${box.x + 20}" y="${y + 28}" font-size="13" font-weight="700" fill="#18181b">${escapeXml(data?.title || '')} (${data?.count ?? 0})</text>`
    );
    parts.push(
      `<text x="${box.x + 20}" y="${y + 44}" font-size="10.5" fill="#64748b">${escapeXml(data?.subtitle || '')}</text>`
    );
  }

  // 2. Edges
  parts.push(
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#6366f1" /></marker></defs>`
  );
  for (const e of edges) {
    const src = absBoxes.get(e.source);
    const tgt = absBoxes.get(e.target);
    if (!src || !tgt) continue;
    const x1 = src.x + src.w;
    const y1 = src.y + headerOffset + src.h / 2;
    const x2 = tgt.x;
    const y2 = tgt.y + headerOffset + tgt.h / 2;
    const cx1 = x1 + (x2 - x1) * 0.45;
    const cx2 = x2 - (x2 - x1) * 0.45;
    const stroke = (e.style as any)?.stroke || '#6366f1';
    parts.push(
      `<path d="M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-opacity="0.75" marker-end="url(#arrow)" />`
    );
  }

  // 3. Entity Cards
  for (const n of nodes) {
    if (n.type === 'zoneGroup') continue;
    const box = absBoxes.get(n.id)!;
    const y = box.y + headerOffset;
    const ent = (n.data as any)?.entity;
    const label = ent?.label || (n.data as any)?.module?.name || n.id;
    const subtitle = ent?.subtitle || 'Data Module';
    const badge = ent?.badge || 'Module';
    const statusHex = STATUS_HEX[ent?.status || 'active'] || '#10b981';

    parts.push(
      `<rect x="${box.x}" y="${y}" width="${box.w}" height="${box.h}" rx="14" fill="#ffffff" stroke="#e4e4e7" stroke-width="1.5" />`
    );
    parts.push(`<circle cx="${box.x + 18}" cy="${y + 24}" r="3.5" fill="${statusHex}" />`);
    parts.push(
      `<text x="${box.x + 28}" y="${y + 28}" font-size="12" font-weight="700" fill="#18181b">${escapeXml(truncate(label, 28))}</text>`
    );
    parts.push(
      `<text x="${box.x + 16}" y="${y + 46}" font-size="10.5" fill="#71717a">${escapeXml(truncate(subtitle, 34))}</text>`
    );
    parts.push(
      `<rect x="${box.x + 14}" y="${y + 58}" width="84" height="18" rx="6" fill="#f4f4f5" />`
    );
    parts.push(
      `<text x="${box.x + 20}" y="${y + 70}" font-size="9.5" font-weight="600" fill="#52525b">${escapeXml(truncate(badge, 14))}</text>`
    );
  }

  parts.push(`</svg>`);
  return { svg: parts.join('\n'), width: totalW, height: totalH };
}

export function downloadSystemMapSvg(nodes: Node[], edges: Edge[], tenantName: string): void {
  const { svg } = buildSystemMapSvg(nodes, edges, `${tenantName || 'Aurora'} — System Map`);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(tenantName || 'aurora').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-system-map.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadSystemMapPng(
  nodes: Node[],
  edges: Edge[],
  tenantName: string
): Promise<void> {
  const { svg, width, height } = buildSystemMapSvg(
    nodes,
    edges,
    `${tenantName || 'Aurora'} — System Map`
  );
  const scale = 2; // Crisp retina PNG
  const img = new Image();
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  await new Promise<void>((resolve, reject) => {
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width * scale;
        canvas.height = height * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${(tenantName || 'aurora').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-system-map.png`;
        a.click();
        resolve();
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}
