import type { Edge, Node } from '@xyflow/react';
import type { OrgGraphData } from '../../../../hooks/useOrgGraph';
import { NODE_DIMS } from './orgLayout';

function escapeCsv(val: string | number | boolean | null | undefined): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportOrgCsv(graph: OrgGraphData) {
  const headers = [
    'Position ID',
    'Position Title',
    'Reports To',
    'Occupant',
    'Email',
    'Type',
    'Contractor',
    'Team',
    'Status',
    'On Leave',
    'Direct Reports',
    'Subtree Headcount',
    'Successors',
  ];

  const rows: string[][] = [];

  graph.positions.forEach((pos) => {
    if (pos.occupants.length === 0) {
      rows.push([
        pos.positionNumber,
        pos.title,
        pos.parentTitle || 'Organization',
        'VACANT',
        '',
        'Open Slot',
        'No',
        '',
        'Vacant',
        'No',
        String(pos.directReportCount),
        String(pos.totalSubtreeHeadcount),
        pos.successors.map((s) => s.name).join('; '),
      ]);
    } else {
      pos.occupants.forEach((occ) => {
        rows.push([
          pos.positionNumber,
          pos.title,
          pos.parentTitle || 'Organization',
          occ.name,
          occ.email,
          occ.isSynthetic ? 'AI Agent' : 'Human',
          occ.isContractor ? 'Yes' : 'No',
          occ.teamName || 'Unassigned',
          occ.status,
          occ.isOnLeave ? occ.leaveType || 'Yes' : 'No',
          String(pos.directReportCount),
          String(pos.totalSubtreeHeadcount),
          pos.successors.map((s) => s.name).join('; '),
        ]);
      });
    }
  });

  graph.unassignedMembers.forEach((m) => {
    rows.push([
      'UNASSIGNED',
      'No Position',
      '',
      m.name,
      m.email,
      m.isSynthetic ? 'AI Agent' : 'Human',
      m.isContractor ? 'Yes' : 'No',
      m.teamName || 'Unassigned',
      m.status,
      m.isOnLeave ? 'Yes' : 'No',
      '0',
      '0',
      '',
    ]);
  });

  const csvContent = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map(escapeCsv).join(',')),
  ].join('\n');

  const safeName = graph.organization.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `${safeName || 'organization'}-org-roster.csv`
  );
}

function getNodeDims(type?: string) {
  switch (type) {
    case 'orgRootNode':
      return NODE_DIMS.orgRoot;
    case 'sectionHeaderNode':
      return NODE_DIMS.sectionHeader;
    case 'teamNode':
      return NODE_DIMS.team;
    case 'memberNode':
      return NODE_DIMS.member;
    default:
      return NODE_DIMS.position;
  }
}

function buildStandaloneSvg(nodes: Node[], edges: Edge[], orgName: string): {
  svg: string;
  width: number;
  height: number;
} {
  if (nodes.length === 0) {
    return { svg: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"></svg>', width: 800, height: 400 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const boxMap = new Map<string, { x: number; y: number; w: number; h: number }>();
  nodes.forEach((n) => {
    const { width: w, height: h } = getNodeDims(n.type);
    const x = n.position.x;
    const y = n.position.y;
    boxMap.set(n.id, { x, y, w, h });
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x + w > maxX) maxX = x + w;
    if (y + h > maxY) maxY = y + h;
  });

  const pad = 64;
  const headerH = 52;
  const width = Math.max(800, Math.round(maxX - minX + pad * 2));
  const height = Math.max(480, Math.round(maxY - minY + pad * 2 + headerH));
  const shiftX = -minX + pad;
  const shiftY = -minY + pad + headerH;

  const edgePaths = edges
    .map((e) => {
      const src = boxMap.get(e.source);
      const tgt = boxMap.get(e.target);
      if (!src || !tgt) return '';
      const isLR = (e.data as any)?.orientation === 'LR';
      const sx = isLR ? src.x + src.w + shiftX : src.x + src.w / 2 + shiftX;
      const sy = isLR ? src.y + src.h / 2 + shiftY : src.y + src.h + shiftY;
      const tx = isLR ? tgt.x + shiftX : tgt.x + tgt.w / 2 + shiftX;
      const ty = isLR ? tgt.y + tgt.h / 2 + shiftY : tgt.y + shiftY;
      const midX = (sx + tx) / 2;
      const midY = (sy + ty) / 2;
      const d = isLR
        ? `M ${sx} ${sy} L ${midX} ${sy} L ${midX} ${ty} L ${tx} ${ty}`
        : `M ${sx} ${sy} L ${sx} ${midY} L ${tx} ${midY} L ${tx} ${ty}`;
      const dashed = (e.data as any)?.isCrossLink || (e.data as any)?.isDashed ? ' stroke-dasharray="5 4"' : '';
      return `<path d="${d}" fill="none" stroke="#cbd5e1" stroke-width="1.75"${dashed} />`;
    })
    .join('\n');

  const nodeCards = nodes
    .map((n) => {
      const box = boxMap.get(n.id)!;
      const x = box.x + shiftX;
      const y = box.y + shiftY;
      const d = n.data as any;

      let title = '';
      let subtitle = '';
      let badge = '';
      let accent = '#6366f1';

      if (n.type === 'orgRootNode') {
        title = d.organization?.name || orgName;
        subtitle = `${d.summary?.humans ?? 0} people · ${d.summary?.aiAgents ?? 0} agents · ${d.summary?.totalTeams ?? 0} teams`;
        badge = 'ORGANIZATION';
        accent = '#4f46e5';
      } else if (n.type === 'positionNode') {
        const pos = d.position;
        title = pos?.title || 'Position';
        subtitle = pos?.occupants?.[0]?.name || 'Vacant';
        badge = pos?.positionNumber || '';
        accent = pos?.occupantCount === 0 ? '#f59e0b' : '#6366f1';
      } else if (n.type === 'teamNode') {
        const team = d.team;
        title = team?.name || 'Team';
        subtitle = `${team?.memberCount ?? 0} people · ${team?.agentCount ?? 0} agents`;
        badge = 'TEAM';
        accent = d.accent?.hex || '#10b981';
      } else if (n.type === 'memberNode') {
        const m = d.member;
        title = m?.name || 'Member';
        subtitle = m?.positionTitle || 'No position';
        badge = m?.isSynthetic ? 'AI AGENT' : m?.roleId || 'STAFF';
        accent = m?.isSynthetic ? '#8b5cf6' : '#0ea5e9';
      } else {
        title = d.title || '';
        subtitle = d.subtitle || '';
        badge = String(d.count ?? '');
      }

      return `
        <g transform="translate(${x}, ${y})">
          <rect width="${box.w}" height="${box.h}" rx="12" fill="#ffffff" stroke="#e4e4e7" stroke-width="1.5" />
          <rect x="12" y="0" width="${box.w - 24}" height="3.5" rx="2" fill="${accent}" />
          <text x="14" y="24" font-family="Inter, system-ui, sans-serif" font-size="10" font-weight="600" fill="#6366f1">${escapeXml(badge.slice(0, 24))}</text>
          <text x="14" y="48" font-family="Inter, system-ui, sans-serif" font-size="13" font-weight="700" fill="#18181b">${escapeXml(title.slice(0, 32))}</text>
          <text x="14" y="70" font-family="Inter, system-ui, sans-serif" font-size="11.5" font-weight="500" fill="#52525b">${escapeXml(subtitle.slice(0, 36))}</text>
        </g>
      `;
    })
    .join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#fafafa" />
  <text x="${pad}" y="36" font-family="Inter, system-ui, sans-serif" font-size="18" font-weight="700" fill="#18181b">${escapeXml(orgName)} — Organization Chart</text>
  <text x="${width - pad}" y="36" text-anchor="end" font-family="Inter, system-ui, sans-serif" font-size="11" fill="#71717a">Exported ${new Date().toLocaleDateString()}</text>
  ${edgePaths}
  ${nodeCards}
</svg>`;

  return { svg, width, height };
}

export function exportOrgSvg(nodes: Node[], edges: Edge[], orgName: string) {
  const { svg } = buildStandaloneSvg(nodes, edges, orgName);
  const safeName = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
    `${safeName || 'organization'}-org-chart.svg`
  );
}

export async function exportOrgPng(nodes: Node[], edges: Edge[], orgName: string) {
  const { svg, width, height } = buildStandaloneSvg(nodes, edges, orgName);
  const scale = 2;
  const img = new Image();
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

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
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            const safeName = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            triggerDownload(pngBlob, `${safeName || 'organization'}-org-chart.png`);
          }
          URL.revokeObjectURL(url);
          resolve();
        }, 'image/png');
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}
