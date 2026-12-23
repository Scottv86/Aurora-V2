import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Search,
  Loader2,
  ExternalLink,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { API_BASE_URL } from '../../config';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { KnowledgeBaseBlockConfig, PlatformBlockRuntimeProps } from './types';

export const KnowledgeBaseBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: KnowledgeBaseBlockConfig = (field.knowledgeBaseConfig as KnowledgeBaseBlockConfig) || {};

  const [articles, setArticles] = useState<any[]>([]);
  const [query, setQuery] = useState(cfg.searchQuery || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadArticles = useCallback(async () => {
    if (editMode) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set('query', query.trim());
      if (cfg.categoryFilter) qs.set('documentType', cfg.categoryFilter);
      const res = await platformApiFetch<any>(tenantId, `/api/documents?${qs.toString()}`);
      const list = Array.isArray(res?.documents) ? res.documents : Array.isArray(res) ? res : [];
      setArticles(list.slice(0, cfg.maxArticles || 8));
    } catch (e: any) {
      setError(e.message || 'Unable to search Knowledge Base');
    } finally {
      setLoading(false);
    }
  }, [tenantId, editMode, query, cfg.categoryFilter, cfg.maxArticles]);

  useEffect(() => {
    const t = setTimeout(loadArticles, 250);
    return () => clearTimeout(t);
  }, [loadArticles]);

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <BookOpen size={16} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Knowledge Base Context'}
            </div>
            <div className="text-[10px] text-zinc-500">
              SOPs, Policy Guides & Institutional Reference Articles
            </div>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-violet-500/15 text-violet-700 dark:text-violet-300">
          Knowledge
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <BookOpen size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Knowledge Base Context'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {cfg.categoryFilter ? `Category: ${cfg.categoryFilter}` : 'Reference SOPs & Policies'}
            </div>
          </div>
        </div>

        {cfg.allowSearch !== false && (
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guides..."
              className="pl-7 pr-2.5 py-1 text-[11px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 w-40"
            />
          </div>
        )}
      </div>

      <div className="p-3.5 space-y-2">
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}

        {loading && articles.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 size={13} className="animate-spin" /> Searching Knowledge Base...
          </div>
        ) : articles.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400">
            No matching Knowledge Base articles found.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {articles.map((art) => (
              <a
                key={art.id}
                href={`${API_BASE_URL}/api/documents/stream/${art.id}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText size={14} className="text-violet-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                      {art.filename || art.title || art.name}
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      {art.documentType || art.classification || 'Knowledge Article'}
                    </div>
                  </div>
                </div>
                <ExternalLink size={12} className="text-zinc-400 shrink-0" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
