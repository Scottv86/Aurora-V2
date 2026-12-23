import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { ApprovalPanelBlockConfig, PlatformBlockRuntimeProps } from './types';

interface ApprovalItem {
  id: string;
  sourceId?: string;
  category: string;
  title: string;
  description?: string;
  status: string;
  urgency?: string;
  submittedAt?: string;
  requester?: { name?: string; email?: string };
  metadata?: Record<string, any>;
}

export const ApprovalPanelBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: ApprovalPanelBlockConfig = (field.approvalPanelConfig as ApprovalPanelBlockConfig) || {};

  const [items, setItems] = useState<ApprovalItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ApprovalItem | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadApprovals = useCallback(async () => {
    if (editMode) return;
    setLoading(true);
    setError(null);
    try {
      const statusParam = cfg.showCompleted ? 'ALL' : 'PENDING';
      const catParam = cfg.categoryFilter && cfg.categoryFilter !== 'ALL' ? cfg.categoryFilter : 'ALL';
      const res = await platformApiFetch<any>(
        tenantId,
        `/api/approvals?status=${encodeURIComponent(statusParam)}&category=${encodeURIComponent(catParam)}`
      );
      const list: ApprovalItem[] = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
      const filtered = recordId
        ? list.filter(
            (i) =>
              i.sourceId === recordId ||
              i.metadata?.recordId === recordId ||
              i.id.includes(recordId)
          )
        : list;
      setItems(filtered.slice(0, 15));
    } catch (e: any) {
      setError(e.message || 'Unable to load approvals');
    } finally {
      setLoading(false);
    }
  }, [tenantId, editMode, recordId, cfg.showCompleted, cfg.categoryFilter]);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  const submitDecision = async (item: ApprovalItem, decision: 'APPROVE' | 'REJECT', notes?: string) => {
    if (readonly) return;
    setDecidingId(item.id);
    setError(null);
    try {
      await platformApiFetch(tenantId, `/api/approvals/${encodeURIComponent(item.id)}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          notes: notes || undefined,
          category: item.category,
          sourceId: item.sourceId,
        }),
      });
      setRejectTarget(null);
      setDecisionNotes('');
      await loadApprovals();
    } catch (e: any) {
      setError(e.message || `Failed to ${decision.toLowerCase()} item`);
    } finally {
      setDecidingId(null);
    }
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <ShieldCheck size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'Approvals Panel'}
              </div>
              <div className="text-[10px] text-zinc-500">
                Approvals Hub • {cfg.categoryFilter || 'ALL'} • Inline Approve / Reject
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            Governance
          </span>
        </div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 flex items-center justify-between">
          <span className="text-[10px] text-zinc-500">Pending approval requests for this record</span>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold">Approve</span>
            <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 text-[9px] font-bold">Reject</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <ShieldCheck size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Approvals Panel'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {items.length} {items.length === 1 ? 'approval' : 'approvals'} linked to this record
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={loadApprovals}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          title="Refresh approvals"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="p-3.5 space-y-2.5">
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 size={13} className="animate-spin" /> Loading approvals...
          </div>
        ) : items.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400">
            No {cfg.showCompleted ? '' : 'pending '}approvals for this record.
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item) => {
              const isPending = String(item.status).toUpperCase() === 'PENDING';
              const isBusy = decidingId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/40 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                          {item.title}
                        </span>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded text-[9px] font-bold uppercase',
                            isPending
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : item.status === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          )}
                        >
                          {item.status}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-[11px] text-zinc-500 mt-0.5 line-clamp-2">{item.description}</p>
                      )}
                      <div className="text-[10px] text-zinc-400 mt-1 flex items-center gap-2">
                        {item.requester?.name && <span>Requested by {item.requester.name}</span>}
                        {item.submittedAt && (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={10} /> {new Date(item.submittedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>

                    {isPending && cfg.allowInlineDecide !== false && !readonly && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => submitDecision(item, 'APPROVE')}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 flex items-center gap-1"
                        >
                          {isBusy ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />}
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (cfg.requireNotesOnReject !== false) {
                              setRejectTarget(item);
                            } else {
                              submitDecision(item, 'REJECT');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 disabled:opacity-50 flex items-center gap-1"
                        >
                          <XCircle size={11} /> Reject
                        </button>
                      </div>
                    )}
                  </div>

                  {rejectTarget?.id === item.id && (
                    <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                      <MessageSquare size={13} className="text-zinc-400 shrink-0" />
                      <input
                        type="text"
                        value={decisionNotes}
                        onChange={(e) => setDecisionNotes(e.target.value)}
                        placeholder="Reason for rejection..."
                        autoFocus
                        className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                      />
                      <button
                        type="button"
                        onClick={() => submitDecision(item, 'REJECT', decisionNotes)}
                        disabled={!decisionNotes.trim() || isBusy}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-600 text-white disabled:opacity-50"
                      >
                        Confirm Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTarget(null);
                          setDecisionNotes('');
                        }}
                        className="px-2 py-1 rounded-lg text-[11px] text-zinc-500 hover:text-zinc-800"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
