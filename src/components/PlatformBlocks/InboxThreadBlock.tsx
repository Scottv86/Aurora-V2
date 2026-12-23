import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Mail,
  Send,
  RefreshCw,
  Loader2,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch, interpolateRecordTokens } from './api';
import type { InboxThreadBlockConfig, PlatformBlockRuntimeProps } from './types';

export const InboxThreadBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  recordData,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: InboxThreadBlockConfig = (field.inboxThreadConfig as InboxThreadBlockConfig) || {};

  const targetEmail = useMemo(() => {
    if (cfg.emailFieldId && recordData?.[cfg.emailFieldId]) {
      return String(recordData[cfg.emailFieldId]);
    }
    return String(recordData?.email || recordData?.client_email || recordData?.contact_email || '');
  }, [cfg.emailFieldId, recordData]);

  const searchQuery = useMemo(() => {
    if (cfg.subjectFilter) {
      return interpolateRecordTokens(cfg.subjectFilter, recordData, recordId);
    }
    if (recordData?._record_key) return String(recordData._record_key);
    return targetEmail;
  }, [cfg.subjectFilter, recordData, recordId, targetEmail]);

  const [threads, setThreads] = useState<any[]>([]);
  const [activeThread, setActiveThread] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [composing, setComposing] = useState(false);
  const [toInput, setToInput] = useState(targetEmail);
  const [subjectInput, setSubjectInput] = useState('');
  const [bodyInput, setBodyInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  useEffect(() => {
    if (targetEmail && !toInput) setToInput(targetEmail);
  }, [targetEmail, toInput]);

  const loadThreads = useCallback(async () => {
    if (editMode) return;
    setLoading(true);
    setError(null);
    try {
      const qs = searchQuery ? `?search=${encodeURIComponent(searchQuery)}` : '';
      const res = await platformApiFetch<any>(tenantId, `/api/inbox/threads${qs}`);
      const list = Array.isArray(res?.threads) ? res.threads : [];
      setThreads(list.slice(0, cfg.maxThreads || 15));
    } catch (e: any) {
      setError(e.message || 'Unable to load email threads');
    } finally {
      setLoading(false);
    }
  }, [tenantId, editMode, searchQuery, cfg.maxThreads]);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  const handleSend = async (isReply = false) => {
    const recipient = isReply
      ? activeThread?.participants?.[0]?.address || targetEmail || toInput
      : toInput.trim();
    if (!recipient || !bodyInput.trim() || readonly) return;
    setSending(true);
    setError(null);
    setSentNotice(null);
    try {
      const prefix = cfg.defaultSubjectPrefix ? `${cfg.defaultSubjectPrefix} ` : '';
      const subject = isReply
        ? activeThread?.subject || 'Re: Conversation'
        : subjectInput.trim() || `${prefix}${recordData?._record_key || field.label || 'Update'}`;

      await platformApiFetch(tenantId, '/api/inbox/send', {
        method: 'POST',
        body: JSON.stringify({
          to: recipient.split(',').map((s: string) => s.trim()).filter(Boolean),
          subject,
          bodyText: bodyInput,
          bodyHtml: `<p>${bodyInput.replace(/\n/g, '<br/>')}</p>`,
          threadId: isReply ? activeThread?.id : undefined,
        }),
      });
      setBodyInput('');
      setSubjectInput('');
      setComposing(false);
      setSentNotice('Email sent successfully');
      setTimeout(() => setSentNotice(null), 2500);
      await loadThreads();
    } catch (e: any) {
      setError(e.message || 'Failed to send email');
    } finally {
      setSending(false);
    }
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Mail size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'Email / Inbox Thread'}
              </div>
              <div className="text-[10px] text-zinc-500">
                Inbox • {cfg.emailFieldId ? `Bound to ${cfg.emailFieldId}` : 'Auto-matched by record key / email'}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-sky-500/15 text-sky-700 dark:text-sky-300">
            Inbox
          </span>
        </div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-[10px] text-zinc-500">
          Live email conversation history + inline compose & reply
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5 min-w-0">
          {activeThread && (
            <button
              type="button"
              onClick={() => setActiveThread(null)}
              className="p-1 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
            >
              <ChevronLeft size={14} />
            </button>
          )}
          <div className="w-7 h-7 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Mail size={15} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
              {activeThread ? activeThread.subject : field.label || 'Email / Inbox Thread'}
            </div>
            <div className="text-[10px] text-zinc-500 truncate">
              {activeThread
                ? `${activeThread.messages?.length || 0} messages`
                : `${threads.length} thread${threads.length === 1 ? '' : 's'}${searchQuery ? ` matching "${searchQuery}"` : ''}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!readonly && cfg.allowCompose !== false && !activeThread && (
            <button
              type="button"
              onClick={() => setComposing((c) => !c)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1 shadow-xs"
            >
              <Plus size={12} /> Compose
            </button>
          )}
          <button
            type="button"
            onClick={loadThreads}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            title="Refresh inbox"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}
        {sentNotice && (
          <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] flex items-center gap-2">
            <CheckCircle2 size={13} /> <span>{sentNotice}</span>
          </div>
        )}

        {composing && !activeThread && !readonly && (
          <div className="p-3 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] space-y-2">
            <input
              type="email"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              placeholder="To (comma-separated emails)..."
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
            />
            <input
              type="text"
              value={subjectInput}
              onChange={(e) => setSubjectInput(e.target.value)}
              placeholder="Subject..."
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
            />
            <textarea
              rows={3}
              value={bodyInput}
              onChange={(e) => setBodyInput(e.target.value)}
              placeholder="Write your email..."
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setComposing(false)}
                className="px-2.5 py-1 rounded-lg text-[11px] text-zinc-500 hover:text-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending || !toInput.trim() || !bodyInput.trim()}
                onClick={() => handleSend(false)}
                className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 flex items-center gap-1"
              >
                {sending ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
                Send Email
              </button>
            </div>
          </div>
        )}

        {activeThread ? (
          <div className="space-y-3">
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {(activeThread.messages || []).map((msg: any) => (
                <div
                  key={msg.id}
                  className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 space-y-1"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-zinc-800 dark:text-zinc-200">
                      {msg.fromName || msg.fromEmail || 'Sender'}
                    </span>
                    <span className="text-zinc-400">
                      {msg.sentAt ? new Date(msg.sentAt).toLocaleString() : ''}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">
                    {msg.bodyText || msg.snippet || ''}
                  </div>
                </div>
              ))}
            </div>

            {!readonly && cfg.allowReply !== false && (
              <div className="flex gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <input
                  type="text"
                  value={bodyInput}
                  onChange={(e) => setBodyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend(true);
                    }
                  }}
                  placeholder="Write a quick reply..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                />
                <button
                  type="button"
                  disabled={sending || !bodyInput.trim()}
                  onClick={() => handleSend(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 flex items-center gap-1"
                >
                  {sending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                  Reply
                </button>
              </div>
            )}
          </div>
        ) : loading && threads.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 size={13} className="animate-spin" /> Loading email threads...
          </div>
        ) : threads.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400">
            No matching email threads found.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {threads.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveThread(t)}
                className="w-full px-3 py-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/50 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                    {t.subject || '(No Subject)'}
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">{t.snippet || ''}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-[10px] text-zinc-400">
                  <span>{t.lastActivityAt ? new Date(t.lastActivityAt).toLocaleDateString() : ''}</span>
                  <ChevronRight size={13} />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
