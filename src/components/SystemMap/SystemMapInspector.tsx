import React from 'react';
import {
  X,
  ArrowDownLeft,
  ArrowUpRight,
  ExternalLink,
  Globe,
  Layers,
  Share2,
  CheckCircle2,
  PauseCircle,
  AlertTriangle,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { SystemMapEdgeData, SystemMapEntityNode, SystemMapNodeStatus, SystemMapZone } from './types';

interface SystemMapInspectorProps {
  node: SystemMapEntityNode | null;
  allNodes: SystemMapEntityNode[];
  edges: SystemMapEdgeData[];
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onOpenEditor: (route: string) => void;
  onDeleteManualNode?: (manualId: string) => Promise<void>;
}

const ZONE_LABELS: Record<SystemMapZone, { label: string; Icon: React.FC<{ size?: number }>; tone: string }> = {
  external_in: {
    label: 'Outside Aurora · Inbound',
    Icon: Globe,
    tone: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
  },
  internal: {
    label: 'Inside Aurora',
    Icon: Layers,
    tone: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30',
  },
  external_out: {
    label: 'Outside Aurora · External Service',
    Icon: Share2,
    tone: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  },
};

const STATUS_BADGE: Record<SystemMapNodeStatus, { label: string; Icon: React.FC<{ size?: number }>; tone: string }> = {
  active: { label: 'Active', Icon: CheckCircle2, tone: 'text-emerald-600 dark:text-emerald-400' },
  inactive: { label: 'Paused / Draft', Icon: PauseCircle, tone: 'text-zinc-500 dark:text-zinc-400' },
  warning: { label: 'Needs Attention', Icon: AlertTriangle, tone: 'text-amber-600 dark:text-amber-400' },
  error: { label: 'Error', Icon: AlertCircle, tone: 'text-rose-600 dark:text-rose-400' },
};

export const SystemMapInspector: React.FC<SystemMapInspectorProps> = ({
  node,
  allNodes,
  edges,
  onClose,
  onSelectNode,
  onOpenEditor,
  onDeleteManualNode,
}) => {
  if (!node) return null;

  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
  const upstream = edges
    .filter((e) => e.target === node.id)
    .map((e) => ({ edge: e, peer: nodeMap.get(e.source) }))
    .filter((item): item is { edge: SystemMapEdgeData; peer: SystemMapEntityNode } => Boolean(item.peer));

  const downstream = edges
    .filter((e) => e.source === node.id)
    .map((e) => ({ edge: e, peer: nodeMap.get(e.target) }))
    .filter((item): item is { edge: SystemMapEdgeData; peer: SystemMapEntityNode } => Boolean(item.peer));

  const zoneInfo = ZONE_LABELS[node.zone];
  const ZoneIcon = zoneInfo.Icon;
  const statusInfo = STATUS_BADGE[node.status] || STATUS_BADGE.active;
  const StatusIcon = statusInfo.Icon;

  // Build a plain-English summary sentence for non-technical readers
  const summaryParts: string[] = [];
  if (upstream.length > 0) {
    summaryParts.push(
      `receives input from ${upstream.length} item${upstream.length === 1 ? '' : 's'} (${upstream
        .slice(0, 2)
        .map((u) => u.peer.label)
        .join(', ')}${upstream.length > 2 ? ', …' : ''})`
    );
  }
  if (downstream.length > 0) {
    summaryParts.push(
      `connects onward to ${downstream.length} item${downstream.length === 1 ? '' : 's'} (${downstream
        .slice(0, 2)
        .map((d) => d.peer.label)
        .join(', ')}${downstream.length > 2 ? ', …' : ''})`
    );
  }

  return (
    <aside className="w-80 sm:w-96 h-full bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col shrink-0 shadow-2xl z-20 animate-in slide-in-from-right-4 duration-200">
      {/* Header */}
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${zoneInfo.tone}`}
            >
              <ZoneIcon size={11} />
              {zoneInfo.label}
            </span>
            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${statusInfo.tone}`}>
              <StatusIcon size={12} />
              {statusInfo.label}
            </span>
          </div>
          <h3 className="text-sm font-bold text-zinc-900 dark:text-white truncate">{node.label}</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{node.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          aria-label="Close inspector"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Live Health Warning / Error Banner */}
        {node.healthNote && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
              node.status === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-500/40 text-amber-700 dark:text-amber-300'
            }`}
          >
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Needs Attention</p>
              <p className="mt-0.5 leading-relaxed opacity-90">{node.healthNote}</p>
            </div>
          </div>
        )}

        {/* Plain-English Overview */}
        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            How this fits in
          </p>
          <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {node.description || `${node.label} is configured in this tenancy.`}
          </p>
          {summaryParts.length > 0 ? (
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              It {summaryParts.join(' and ')}.
            </p>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">
              No direct links detected yet — standalone component.
            </p>
          )}
        </div>

        {/* Upstream */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
              <ArrowDownLeft size={13} className="text-sky-500" />
              Fed by ({upstream.length})
            </h4>
          </div>
          {upstream.length === 0 ? (
            <p className="text-xs text-zinc-400 italic">Nothing feeds directly into this item.</p>
          ) : (
            <div className="space-y-1.5">
              {upstream.map(({ edge, peer }) => (
                <button
                  key={edge.id}
                  type="button"
                  onClick={() => onSelectNode(peer.id)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/60 bg-white dark:bg-zinc-950/40 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {peer.label}
                    </span>
                    <span className="text-[10px] text-zinc-400 shrink-0">{peer.badge}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {edge.plainLabel} → <span className="font-medium">{node.label}</span>
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Downstream */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
              <ArrowUpRight size={13} className="text-emerald-500" />
              Feeds into ({downstream.length})
            </h4>
          </div>
          {downstream.length === 0 ? (
            <p className="text-xs text-zinc-400 italic">Nothing downstream connected directly.</p>
          ) : (
            <div className="space-y-1.5">
              {downstream.map(({ edge, peer }) => (
                <button
                  key={edge.id}
                  type="button"
                  onClick={() => onSelectNode(peer.id)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/60 bg-white dark:bg-zinc-950/40 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {peer.label}
                    </span>
                    <span className="text-[10px] text-zinc-400 shrink-0">{peer.badge}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    <span className="font-medium">{node.label}</span> → {edge.plainLabel}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer CTA */}
      {(node.editorRoute || (node.meta?.isManual && onDeleteManualNode)) && (
        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 space-y-2">
          {node.editorRoute && (
            <button
              type="button"
              onClick={() => onOpenEditor(node.editorRoute!)}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <span>Open in Studio</span>
              <ExternalLink size={13} />
            </button>
          )}
          {node.meta?.isManual && onDeleteManualNode && (
            <button
              type="button"
              onClick={() => onDeleteManualNode(node.meta?.manualId || node.entityId)}
              className="w-full py-2 px-4 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Remove Manual Pin</span>
            </button>
          )}
        </div>
      )}
    </aside>
  );
};
