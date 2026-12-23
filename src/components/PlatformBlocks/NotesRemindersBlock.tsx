import React, { useCallback, useEffect, useState } from 'react';
import {
  StickyNote,
  Bell,
  Plus,
  Pin,
  CheckCircle2,
  Circle,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { NotesRemindersBlockConfig, PlatformBlockRuntimeProps } from './types';

export const NotesRemindersBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  moduleId,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: NotesRemindersBlockConfig = (field.notesRemindersConfig as NotesRemindersBlockConfig) || {};

  const [tab, setTab] = useState<'notes' | 'reminders'>(
    cfg.defaultTab === 'reminders' ? 'reminders' : 'notes'
  );
  const [notes, setNotes] = useState<any[]>([]);
  const [reminders, setReminders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [noteBody, setNoteBody] = useState('');
  const [remTitle, setRemTitle] = useState('');
  const [remDue, setRemDue] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (editMode || !recordId) return;
    setLoading(true);
    setError(null);
    try {
      const [nRes, rRes] = await Promise.all([
        platformApiFetch<any>(tenantId, `/api/notes?recordId=${encodeURIComponent(recordId)}`).catch(() => []),
        platformApiFetch<any>(tenantId, `/api/reminders?recordId=${encodeURIComponent(recordId)}`).catch(() => []),
      ]);
      setNotes(Array.isArray(nRes) ? nRes : nRes?.notes || []);
      const rList = Array.isArray(rRes) ? rRes : rRes?.reminders || [];
      setReminders(
        cfg.showCompletedReminders
          ? rList
          : rList.filter((r: any) => String(r.status || '').toUpperCase() !== 'COMPLETED')
      );
    } catch (e: any) {
      setError(e.message || 'Failed to load notes & reminders');
    } finally {
      setLoading(false);
    }
  }, [tenantId, recordId, editMode, cfg.showCompletedReminders]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddNote = async () => {
    if (!noteBody.trim() || !recordId || readonly) return;
    setSaving(true);
    setError(null);
    try {
      await platformApiFetch(tenantId, '/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          body: noteBody.trim(),
          recordId,
          moduleId: moduleId || undefined,
        }),
      });
      setNoteBody('');
      await loadAll();
    } catch (e: any) {
      setError(e.message || 'Failed to save note');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (noteId: string) => {
    if (readonly) return;
    try {
      await platformApiFetch(tenantId, `/api/notes/${noteId}/pin`, { method: 'POST' });
      await loadAll();
    } catch {
      // Non-fatal
    }
  };

  const handleAddReminder = async () => {
    if (!remTitle.trim() || !recordId || readonly) return;
    setSaving(true);
    setError(null);
    try {
      await platformApiFetch(tenantId, '/api/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: remTitle.trim(),
          dueAt: new Date(remDue).toISOString(),
          recordId,
          moduleId: moduleId || undefined,
          priority: 'MEDIUM',
        }),
      });
      setRemTitle('');
      await loadAll();
    } catch (e: any) {
      setError(e.message || 'Failed to create reminder');
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteReminder = async (remId: string) => {
    if (readonly) return;
    try {
      await platformApiFetch(tenantId, `/api/reminders/${remId}/complete`, { method: 'POST' });
      await loadAll();
    } catch {
      // Non-fatal
    }
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <StickyNote size={16} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Notes & Reminders'}
            </div>
            <div className="text-[10px] text-zinc-500">
              Inline Pinned Notes & Follow-Up Task Reminders
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/15 text-amber-700">Notes</span>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-purple-500/15 text-purple-700">Reminders</span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-2.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-1 bg-zinc-200/60 dark:bg-zinc-800/80 p-0.5 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('notes')}
            className={cn(
              'px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition-all',
              tab === 'notes'
                ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            )}
          >
            <StickyNote size={12} /> Notes ({notes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('reminders')}
            className={cn(
              'px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition-all',
              tab === 'reminders'
                ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            )}
          >
            <Bell size={12} /> Reminders ({reminders.length})
          </button>
        </div>
        {loading && <Loader2 size={13} className="animate-spin text-indigo-500" />}
      </div>

      <div className="p-3.5 space-y-3">
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}

        {!recordId ? (
          <div className="py-4 text-center text-xs text-zinc-400">
            Save this record first to add notes and reminders.
          </div>
        ) : tab === 'notes' ? (
          <>
            {!readonly && cfg.allowCreateNote !== false && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddNote();
                    }
                  }}
                  placeholder="Add an internal note..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                />
                <button
                  type="button"
                  disabled={saving || !noteBody.trim()}
                  onClick={handleAddNote}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 flex items-center gap-1"
                >
                  <Plus size={12} /> Add
                </button>
              </div>
            )}
            {notes.length === 0 ? (
              <div className="py-4 text-center text-xs text-zinc-400">No notes yet.</div>
            ) : (
              <div className="space-y-2">
                {notes.slice(0, 8).map((n) => (
                  <div
                    key={n.id}
                    className={cn(
                      'p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2',
                      n.isPinned
                        ? 'border-amber-500/30 bg-amber-500/[0.05]'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40'
                    )}
                  >
                    <div className="min-w-0">
                      <div className="text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">{n.body}</div>
                      <div className="text-[10px] text-zinc-400 mt-1">
                        {n.authorName || 'Team Member'} • {n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}
                      </div>
                    </div>
                    {!readonly && (
                      <button
                        type="button"
                        onClick={() => handleTogglePin(n.id)}
                        className={cn(
                          'p-1 rounded hover:bg-zinc-200/60 dark:hover:bg-zinc-800 shrink-0',
                          n.isPinned ? 'text-amber-500' : 'text-zinc-400'
                        )}
                        title={n.isPinned ? 'Unpin' : 'Pin note'}
                      >
                        <Pin size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            {!readonly && cfg.allowCreateReminder !== false && (
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="Follow-up reminder..."
                  className="flex-1 min-w-[140px] px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                />
                <input
                  type="datetime-local"
                  value={remDue}
                  onChange={(e) => setRemDue(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                />
                <button
                  type="button"
                  disabled={saving || !remTitle.trim()}
                  onClick={handleAddReminder}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 flex items-center gap-1"
                >
                  <Plus size={12} /> Add
                </button>
              </div>
            )}
            {reminders.length === 0 ? (
              <div className="py-4 text-center text-xs text-zinc-400">No active reminders.</div>
            ) : (
              <div className="space-y-1.5">
                {reminders.slice(0, 8).map((r) => {
                  const done = String(r.status || '').toUpperCase() === 'COMPLETED';
                  return (
                    <div
                      key={r.id}
                      className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/40 flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        disabled={readonly || done}
                        onClick={() => handleCompleteReminder(r.id)}
                        className="flex items-center gap-2 text-left min-w-0"
                      >
                        {done ? (
                          <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                        ) : (
                          <Circle size={14} className="text-zinc-400 hover:text-indigo-500 shrink-0" />
                        )}
                        <span className={cn('truncate', done && 'line-through text-zinc-400')}>
                          {r.title}
                        </span>
                      </button>
                      <span className="text-[10px] text-zinc-400 shrink-0">
                        {r.dueAt ? new Date(r.dueAt).toLocaleString() : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
