import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileJson,
  Inbox,
  RefreshCw,
  Search,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL } from '../../../config';

interface FormSubmissionsAnalyticsViewProps {
  formId: string;
  formName: string;
  tenantId: string;
  token?: string | null;
  fieldLabelMap: Record<string, string>;
  isPersisted: boolean;
}

export const FormSubmissionsAnalyticsView: React.FC<FormSubmissionsAnalyticsViewProps> = ({
  formId,
  formName,
  tenantId,
  token,
  fieldLabelMap,
  isPersisted,
}) => {
  const [subTab, setSubTab] = useState<'submissions' | 'drafts' | 'analytics'>('submissions');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteToken, setConfirmDeleteToken] = useState<string | null>(null);

  const authHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId || '',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [tenantId, token]
  );

  const loadData = async () => {
    if (!isPersisted || !formId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [subRes, anaRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/forms/${formId}/submissions`, { headers: authHeaders }),
        fetch(`${API_BASE_URL}/api/forms/${formId}/analytics`, { headers: authHeaders }).catch((): Response | null => null),
      ]);
      if (!subRes.ok) {
        throw new Error('Could not load form submissions. Please check your permissions or try again.');
      }
      const subJson = await subRes.json();
      setSubmissions(Array.isArray(subJson.submissions) ? subJson.submissions : []);
      setDrafts(Array.isArray(subJson.drafts) ? subJson.drafts : []);
      setStats(subJson.stats || null);

      if (anaRes && anaRes.ok) {
        setAnalytics(await anaRes.json());
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load submissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [formId, isPersisted]);

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/forms/${formId}/submissions/export?format=${format}`, {
        headers: authHeaders,
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${formName.replace(/[^a-zA-Z0-9_-]/g, '_')}_submissions.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${format.toUpperCase()} successfully`);
    } catch {
      toast.error(`Failed to export ${format.toUpperCase()}`);
    }
  };

  const handleDeleteDraft = async (draftToken: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/forms/${formId}/drafts/${encodeURIComponent(draftToken)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (!res.ok) throw new Error('Delete failed');
      setDrafts((prev) => prev.filter((d) => d.token !== draftToken));
      toast.success('Saved draft removed');
    } catch {
      toast.error('Could not delete draft');
    } finally {
      setConfirmDeleteToken(null);
    }
  };

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return submissions;
    return submissions.filter((s) =>
      `${s.customerRef} ${s.submittedBy} ${s.email} ${s.status} ${JSON.stringify(s.data || {})}`
        .toLowerCase()
        .includes(q)
    );
  }, [submissions, searchQuery]);

  if (!isPersisted) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-zinc-50 dark:bg-zinc-950">
        <Inbox size={32} className="text-zinc-300 dark:text-zinc-700 mb-3" />
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Save this form first</h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
          Submissions, saved drafts, and conversion analytics appear here once your form is saved.
        </p>
      </div>
    );
  }

  const maxDailyCount = Math.max(
    1,
    ...(analytics?.dailyTrend || []).map((d: any) => Number(d.count) || 0)
  );

  return (
    <div className="flex-1 overflow-y-auto bg-zinc-50 dark:bg-zinc-950 p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Total Submissions</div>
            <div className="text-2xl font-semibold text-zinc-900 dark:text-white mt-1">
              {stats?.totalSubmissions ?? submissions.length}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Completion Rate</div>
            <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
              {stats?.completionRate ?? 100}%
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">In-Progress Drafts</div>
            <div className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1">
              {stats?.activeDrafts ?? drafts.length}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Avg. Completion Time</div>
            <div className="text-2xl font-semibold text-zinc-900 dark:text-white mt-1">
              {analytics?.totals?.avgDurationSeconds
                ? `${Math.floor(analytics.totals.avgDurationSeconds / 60)}m ${analytics.totals.avgDurationSeconds % 60}s`
                : '—'}
            </div>
          </div>
        </div>

        {/* Sub-nav & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-800/80">
            {[
              { id: 'submissions', label: `Responses (${submissions.length})`, icon: CheckCircle2 },
              { id: 'drafts', label: `Saved Drafts (${drafts.length})`, icon: Clock },
              { id: 'analytics', label: 'Funnel & Trends', icon: BarChart3 },
            ].map((t) => {
              const Icon = t.icon;
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <Icon size={13} />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {subTab === 'submissions' && (
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search responses..."
                  className="h-8 pl-8 pr-3 w-52 rounded-lg text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="h-8 px-3 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={13} />
              CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('json')}
              className="h-8 px-3 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileJson size={13} />
              JSON
            </button>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center justify-center cursor-pointer"
              title="Refresh"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3.5 flex items-center gap-2.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle size={15} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Responses List */}
        {subTab === 'submissions' && (
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {filteredSubmissions.length === 0 ? (
              <div className="p-12 text-center">
                <Inbox size={28} className="mx-auto text-zinc-300 dark:text-zinc-700 mb-2" />
                <div className="text-sm font-medium text-zinc-900 dark:text-white">No responses yet</div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Submitted entries will appear here with formatted answers.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {filteredSubmissions.map((sub) => {
                  const isOpen = expandedId === sub.id;
                  const cleanEntries = Object.entries(sub.data || {}).filter(([k]) => !k.startsWith('_'));
                  return (
                    <div key={sub.id}>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : sub.id)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {isOpen ? <ChevronDown size={14} className="text-zinc-400" /> : <ChevronRight size={14} className="text-zinc-400" />}
                          <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                            {sub.customerRef}
                          </span>
                          <span className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                            {sub.submittedBy}
                          </span>
                          {sub.email && (
                            <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate hidden sm:inline">
                              {sub.email}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            {sub.status}
                          </span>
                          <span className="text-[11px] text-zinc-400">
                            {new Date(sub.createdAt).toLocaleString()}
                          </span>
                        </div>
                      </button>
                      {isOpen && (
                        <div className="px-11 pb-4 pt-1 bg-zinc-50/70 dark:bg-zinc-950/40">
                          {cleanEntries.length === 0 ? (
                            <div className="text-xs text-zinc-500 py-2">No field values captured.</div>
                          ) : (
                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 py-2">
                              {cleanEntries.map(([key, val]) => (
                                <div key={key} className="border-b border-zinc-200/60 dark:border-zinc-800/60 pb-2">
                                  <dt className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                    {fieldLabelMap[key] || key}
                                  </dt>
                                  <dd className="text-xs text-zinc-900 dark:text-zinc-100 mt-0.5 break-words">
                                    {val === null || val === undefined || val === ''
                                      ? '—'
                                      : typeof val === 'object'
                                        ? JSON.stringify(val)
                                        : String(val)}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Saved Drafts */}
        {subTab === 'drafts' && (
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {drafts.length === 0 ? (
              <div className="p-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No active saved drafts.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {drafts.map((d) => (
                  <div key={d.token} className="px-4 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-900 dark:text-white">
                        {d.email || 'Anonymous applicant'}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono">
                        Token: {d.token.slice(0, 14)}… · Saved {d.savedAt ? new Date(d.savedAt).toLocaleString() : 'recently'}
                      </div>
                    </div>
                    {confirmDeleteToken === d.token ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteDraft(d.token)}
                          className="px-2.5 py-1 rounded-md text-xs font-medium bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                        >
                          Confirm remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteToken(null)}
                          className="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteToken(d.token)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                        title="Remove saved draft"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Funnel & Trends */}
        {subTab === 'analytics' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5">
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-white mb-4">
                30-Day Submission Trend
              </h4>
              <div className="h-40 flex items-end gap-1">
                {(analytics?.dailyTrend || []).map((day: any) => {
                  const pct = Math.max(4, Math.round(((Number(day.count) || 0) / maxDailyCount) * 100));
                  return (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.count} submissions`}
                      className="flex-1 bg-indigo-500/80 hover:bg-indigo-600 rounded-t transition-colors"
                      style={{ height: `${pct}%` }}
                    />
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] text-zinc-400 mt-2">
                <span>30 days ago</span>
                <span>Today</span>
              </div>
            </div>

            <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5">
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-white mb-4">
                Step Drop-Off (Multi-Step Forms)
              </h4>
              {Array.isArray(analytics?.stepDropOff) && analytics.stepDropOff.length > 0 ? (
                <div className="space-y-3">
                  {analytics.stepDropOff.map((st: any) => (
                    <div key={st.stepId} className="flex items-center justify-between text-xs">
                      <span className="text-zinc-700 dark:text-zinc-300 font-medium">
                        {st.order}. {st.title}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {st.draftsStoppedHere} draft{st.draftsStoppedHere === 1 ? '' : 's'} paused here
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Enable multi-step mode to track where applicants pause or save drafts.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
