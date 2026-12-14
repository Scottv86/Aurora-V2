import React, { useState, useEffect, useCallback } from 'react';
import {
  Webhook,
  Plus,
  Play,
  RefreshCw,
  Trash2,
  KeyRound,
  Copy,
  Check,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  ShieldCheck,
  AlertCircle,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL } from '../../../config';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { AuroraModal } from '../../UI/AuroraModal';
import { Button, AuroraSpinner } from '../../UI/Primitives';
import { EmptyState } from '../../UI/EmptyState';
import { DeleteConfirmationModal } from '../../Common/DeleteConfirmationModal';
import { clsx } from 'clsx';

export interface WebhookSubscriptionItem {
  id: string;
  name: string;
  url: string;
  hasSecret: boolean;
  eventTypes: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_EVENTS = [
  'record.created',
  'record.updated',
  'record.deleted',
  'record.status_changed',
  'form.submitted',
  'approval.requested',
  'approval.decided',
  'list.row_created',
  'list.row_updated',
  'list.connector_synced',
  'invoice.created',
  'invoice.paid',
  '*',
];

export const OutboundWebhooksPanel: React.FC<{ searchQuery?: string }> = ({ searchQuery = '' }) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;

  const [subscriptions, setSubscriptions] = useState<WebhookSubscriptionItem[]>([]);
  const [supportedEvents, setSupportedEvents] = useState<string[]>(DEFAULT_EVENTS);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formName, setFormName] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formEvents, setFormEvents] = useState<string[]>(['record.created']);

  const [revealedSecret, setRevealedSecret] = useState<{ name: string; secret: string } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<Record<string, any[]>>({});
  const [loadingDeliveries, setLoadingDeliveries] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [replayingLogId, setReplayingLogId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WebhookSubscriptionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      'x-tenant-id': tenant?.id || '',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [tenant?.id, token]
  );

  const fetchWebhooks = useCallback(async () => {
    if (!tenant?.id) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/webhooks`, { headers: authHeaders() });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to load webhooks (${res.status})`);
      }
      const data = await res.json();
      setSubscriptions(Array.isArray(data.subscriptions) ? data.subscriptions : []);
      if (Array.isArray(data.supportedEvents) && data.supportedEvents.length > 0) {
        setSupportedEvents(data.supportedEvents);
      }
    } catch (err: any) {
      toast.error(err.message || 'Could not load outbound webhooks');
    } finally {
      setLoading(false);
    }
  }, [tenant?.id, authHeaders]);

  useEffect(() => {
    fetchWebhooks();
  }, [fetchWebhooks]);

  const fetchDeliveries = async (subId: string) => {
    if (!tenant?.id) return;
    setLoadingDeliveries(subId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/webhooks/${subId}/deliveries`, {
        headers: authHeaders(),
      });
      if (res.ok) {
        const logs = await res.json();
        setDeliveries((prev) => ({ ...prev, [subId]: Array.isArray(logs) ? logs : [] }));
      }
    } finally {
      setLoadingDeliveries(null);
    }
  };

  const handleCreate = async () => {
    if (!formName.trim() || !formUrl.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/webhooks`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          name: formName.trim(),
          url: formUrl.trim(),
          eventTypes: formEvents.length > 0 ? formEvents : ['record.created'],
          isActive: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create webhook');
      }
      setShowCreateModal(false);
      setFormName('');
      setFormUrl('');
      setFormEvents(['record.created']);
      if (data.signingSecret) {
        setRevealedSecret({ name: data.subscription?.name || formName, secret: data.signingSecret });
      }
      toast.success('Outbound webhook created');
      fetchWebhooks();
    } catch (err: any) {
      toast.error(err.message || 'Failed to create webhook');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (sub: WebhookSubscriptionItem) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/webhooks/${sub.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ isActive: !sub.isActive }),
      });
      if (!res.ok) throw new Error('Failed to update status');
      toast.success(`Webhook "${sub.name}" ${!sub.isActive ? 'activated' : 'paused'}`);
      fetchWebhooks();
    } catch (err: any) {
      toast.error(err.message || 'Could not update webhook');
    }
  };

  const handleRotateSecret = async (sub: WebhookSubscriptionItem) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/webhooks/${sub.id}/rotate-secret`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Secret rotation failed');
      if (data.signingSecret) {
        setRevealedSecret({ name: sub.name, secret: data.signingSecret });
      }
      toast.success('Signing secret rotated');
    } catch (err: any) {
      toast.error(err.message || 'Could not rotate secret');
    }
  };

  const handleTest = async (sub: WebhookSubscriptionItem) => {
    setTestingId(sub.id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/webhooks/${sub.id}/test`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        toast.success(`Test delivered (${data.httpStatus} OK in ${data.durationMs}ms)`);
      } else {
        toast.error(data.error || `Test failed (HTTP ${data.httpStatus || res.status})`);
      }
      if (expandedId === sub.id) {
        fetchDeliveries(sub.id);
      }
    } catch (err: any) {
      toast.error(err.message || 'Test request failed');
    } finally {
      setTestingId(null);
    }
  };

  const handleReplay = async (subId: string, logId: string) => {
    setReplayingLogId(logId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/webhooks/${subId}/deliveries/${logId}/replay`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        toast.success(`Event replayed (${data.httpStatus} OK)`);
      } else {
        toast.error(data.error || 'Replay failed');
      }
      fetchDeliveries(subId);
    } finally {
      setReplayingLogId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/webhooks/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Failed to delete webhook');
      toast.success(`Webhook "${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
      fetchWebhooks();
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = subscriptions.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.url.toLowerCase().includes(q) ||
      s.eventTypes.some((e) => e.toLowerCase().includes(q))
    );
  });

  const toggleEvent = (ev: string) => {
    setFormEvents((prev) =>
      prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Outbound Event Webhooks
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Send real-time HMAC-SHA256 signed HTTP notifications to external systems with automatic retries.
          </p>
        </div>
        <Button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium px-3.5 py-2 rounded-lg cursor-pointer"
        >
          <Plus size={14} />
          <span>New Webhook</span>
        </Button>
      </div>

      {/* One-time signing secret banner */}
      {revealedSecret && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <ShieldCheck size={15} />
              <span>Signing secret for "{revealedSecret.name}" (shown once)</span>
            </div>
            <p className="text-xs font-mono text-emerald-900 dark:text-emerald-200 break-all">
              {revealedSecret.secret}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(revealedSecret.secret);
                setCopiedSecret(true);
                toast.success('Signing secret copied');
                setTimeout(() => setCopiedSecret(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              {copiedSecret ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedSecret ? 'Copied' : 'Copy Secret'}</span>
            </button>
            <button
              type="button"
              onClick={() => setRevealedSecret(null)}
              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 cursor-pointer"
              aria-label="Dismiss secret"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-12 flex items-center justify-center">
          <AuroraSpinner className="w-5 h-5 text-indigo-600" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Webhook}
          title="No outbound webhooks configured"
          description="Subscribe an external HTTPS endpoint to workspace events such as record creation, status changes, or approvals."
          action={{ label: 'New Webhook', onClick: () => setShowCreateModal(true) }}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((sub) => {
            const isExpanded = expandedId === sub.id;
            const subLogs = deliveries[sub.id] || [];
            return (
              <div
                key={sub.id}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden"
              >
                <div className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        const next = isExpanded ? null : sub.id;
                        setExpandedId(next);
                        if (next) fetchDeliveries(sub.id);
                      }}
                      className="mt-0.5 p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Inspect delivery history"
                    >
                      {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {sub.name}
                        </span>
                        <span
                          className={clsx(
                            'text-[11px] font-medium px-2 py-0.5 rounded-full',
                            sub.isActive
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                          )}
                        >
                          {sub.isActive ? 'Active' : 'Paused'}
                        </span>
                        {sub.hasSecret && (
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
                            <ShieldCheck size={12} className="text-indigo-500" />
                            HMAC-SHA256
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate mt-1">
                        {sub.url}
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {sub.eventTypes.map((ev) => (
                          <span
                            key={ev}
                            className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-mono text-[11px]"
                          >
                            {ev}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={testingId === sub.id}
                      onClick={() => handleTest(sub)}
                      className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                    >
                      {testingId === sub.id ? <AuroraSpinner className="w-3.5 h-3.5" /> : <Play size={12} />}
                      <span>Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRotateSecret(sub)}
                      className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Rotate signing secret"
                    >
                      <KeyRound size={12} />
                      <span>Rotate Secret</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(sub)}
                      className="px-2.5 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      {sub.isActive ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(sub)}
                      className="p-2 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title="Delete webhook"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Recent Deliveries
                      </span>
                      <button
                        type="button"
                        onClick={() => fetchDeliveries(sub.id)}
                        className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                      >
                        <RefreshCw size={12} />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {loadingDeliveries === sub.id ? (
                      <div className="py-4 flex justify-center">
                        <AuroraSpinner className="w-4 h-4 text-indigo-500" />
                      </div>
                    ) : subLogs.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-3">
                        No deliveries recorded yet. Click "Test" to send a signed event.
                      </p>
                    ) : (
                      <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-900">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-500">
                            <tr>
                              <th className="py-2 px-3">Time</th>
                              <th className="py-2 px-3">Event</th>
                              <th className="py-2 px-3">Status</th>
                              <th className="py-2 px-3">Latency</th>
                              <th className="py-2 px-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                            {subLogs.map((log) => {
                              const meta = log.payload?.metadata || {};
                              const isOk = log.status === 'SUCCESS';
                              return (
                                <tr key={log.id}>
                                  <td className="py-2 px-3 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                                    {new Date(log.timestamp).toLocaleString()}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-[11px] text-zinc-800 dark:text-zinc-200">
                                    {meta.eventType || 'event'}
                                  </td>
                                  <td className="py-2 px-3">
                                    <span
                                      className={clsx(
                                        'px-2 py-0.5 rounded-full text-[11px] font-medium',
                                        isOk
                                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      )}
                                    >
                                      {meta.httpStatus ? `HTTP ${meta.httpStatus}` : log.status}
                                    </span>
                                    {log.errorMessage && (
                                      <p className="text-[11px] text-rose-500 mt-0.5 truncate max-w-xs" title={log.errorMessage}>
                                        {log.errorMessage}
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-[11px] text-zinc-500">
                                    {meta.durationMs != null ? `${meta.durationMs}ms` : '—'}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <button
                                      type="button"
                                      disabled={replayingLogId === log.id}
                                      onClick={() => handleReplay(sub.id, log.id)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer disabled:opacity-50"
                                    >
                                      <RotateCcw size={11} />
                                      <span>{replayingLogId === log.id ? 'Replaying...' : 'Replay'}</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Webhook Modal */}
      <AuroraModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">New Outbound Webhook</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Aurora signs every request with HMAC-SHA256 in the <code className="font-mono">x-aurora-signature</code> header.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(false)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Webhook Name</label>
            <input
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="e.g. ERP Order Sync"
              className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Destination URL</label>
            <input
              type="url"
              value={formUrl}
              onChange={(e) => setFormUrl(e.target.value)}
              placeholder="https://api.yourcompany.com/webhooks/aurora"
              className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
              Subscribed Events ({formEvents.length} selected)
            </label>
            <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
              {supportedEvents.map((ev) => {
                const checked = formEvents.includes(ev);
                return (
                  <label
                    key={ev}
                    className={clsx(
                      'flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-mono cursor-pointer transition-colors',
                      checked
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEvent(ev)}
                      className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="truncate">{ev === '*' ? '* (All events)' : ev}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle size={14} className="shrink-0 mt-0.5" />
            <span>A cryptographically random signing secret will be generated and displayed once upon creation.</span>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={() => setShowCreateModal(false)} className="text-xs px-3 py-1.5 rounded-lg">
            Cancel
          </Button>
          <Button
            disabled={saving || !formName.trim() || !formUrl.trim()}
            onClick={handleCreate}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-4 py-1.5 rounded-lg"
          >
            {saving ? 'Creating...' : 'Create Webhook'}
          </Button>
        </div>
      </AuroraModal>

      <DeleteConfirmationModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete Outbound Webhook"
        description="Are you sure you want to delete this webhook subscription? External systems will stop receiving events immediately."
        itemName={deleteTarget?.name}
        isDeleting={deleting}
      />
    </div>
  );
};
