import React, { useState } from 'react';
import {
  X,
  Upload,
  BookOpen,
  HardDrive,
  BarChart2,
  Search,
  Plus,
  Check,
  Globe,
  Link2,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { ContextSource } from '../../types/solutions';
import { AppContextService, AppContextItem } from '../../services/appContextService';
import { API_BASE_URL } from '../../config';
import { supabase } from '../../lib/supabase';
import { usePlatform } from '../../hooks/usePlatform';
import { AuroraModal } from '../UI/AuroraModal';
import { toast } from 'sonner';
import { AuroraSpinner } from '../UI/Primitives';

const getAuthToken = async (): Promise<string> => {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) return session.access_token;
  } catch (_) {}

  const authDataStr = localStorage.getItem('aurora_auth');
  if (authDataStr) {
    try {
      const authData = JSON.parse(authDataStr);
      return authData?.access_token || authData?.token || '';
    } catch (_) {}
  }
  return '';
};

export interface AddContextSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddLocalFiles: (files: FileList) => void;
  onAddContextSource: (source: ContextSource) => void;
}

export const AddContextSourceModal: React.FC<AddContextSourceModalProps> = ({
  isOpen,
  onClose,
  onAddLocalFiles,
  onAddContextSource
}) => {
  const { tenant } = usePlatform();
  const [activeTab, setActiveTab] = useState<'upload' | 'website' | 'kb' | 'drive' | 'apps'>('kb');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [webUrl, setWebUrl] = useState('');
  const [webTitle, setWebTitle] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);

  const handleAddWebLink = async () => {
    if (!webUrl.trim()) {
      toast.error('Please enter a valid website URL.');
      return;
    }

    let formattedUrl = webUrl.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    let defaultName = 'Web Document Source';
    try {
      const urlObj = new URL(formattedUrl);
      defaultName = urlObj.hostname.replace(/^www\./, '');
    } catch {
      setWebError('Please enter a valid http:// or https:// URL.');
      return;
    }

    setIsFetchingUrl(true);
    setWebError(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);

    try {
      const token = await getAuthToken();
      const tenantId = tenant?.id || localStorage.getItem('aurora_active_tenant_id') || 'default-tenant';
      const res = await fetch(`${API_BASE_URL}/api/solutions/ingest-url`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ url: formattedUrl }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || `Failed to fetch webpage (HTTP ${res.status}).`;
        setWebError(msg);
        toast.error(msg);
        return;
      }

      const newSource: ContextSource = {
        id: `src_web_${Date.now()}`,
        name: webTitle.trim() || data.title || defaultName,
        type: data.contentType === 'application/pdf' ? 'pdf' : 'other',
        size: data.size || 'Web Page',
        uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: 'PROCESSED',
        sourceOrigin: 'WEBSITE',
        contentSummary: data.contentSummary || `Extracted web content from ${data.url || formattedUrl}`,
        rawText: data.rawText || '',
      };

      onAddContextSource(newSource);
      toast.success(`Extracted "${newSource.name}" (${data.size || 'web page'}) into Sources.`);
      setWebUrl('');
      setWebTitle('');
      setWebError(null);
      onClose();
    } catch (err: any) {
      const msg =
        err?.name === 'AbortError'
          ? 'Fetching timed out after 45s. The page or PDF may be too large or slow to respond.'
          : err?.message || 'Network error while fetching webpage.';
      setWebError(msg);
      toast.error(msg);
    } finally {
      window.clearTimeout(timeoutId);
      setIsFetchingUrl(false);
    }
  };

  const handleImportAction = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (activeTab === 'website') {
      handleAddWebLink();
    } else {
      handleImportSelected();
    }
  };



  const kbArticles = AppContextService.getKnowledgeBaseArticles();
  const driveDocs = AppContextService.getDriveDocuments();
  const appSources = AppContextService.getPlatformAppSources();

  const handleToggleItem = (itemId: string) => {
    setSelectedItemIds(prev => 
      prev.includes(itemId) ? prev.filter(id => id !== itemId) : [...prev, itemId]
    );
  };

  const handleImportSelected = () => {
    let importedCount = 0;
    const allItems: AppContextItem[] = [...kbArticles, ...driveDocs, ...appSources];

    selectedItemIds.forEach(id => {
      const item = allItems.find(i => i.id === id);
      if (item) {
        const source = AppContextService.convertToContextSource(item);
        onAddContextSource(source);
        importedCount++;
      }
    });

    if (importedCount > 0) {
      toast.success(`Imported ${importedCount} context source(s) into Solution Studio.`);
    }

    setSelectedItemIds([]);
    onClose();
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-4xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col h-[600px] max-h-[88vh]"
    >
      {/* Modal Header Bar */}
      <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
            Add Context Source
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Connect documents from repositories, web URLs, or local files to ground AI solution blueprints.
          </p>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
        >
          <X size={16} />
        </button>
      </div>

      {/* 2-Column Split Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar Category Navigation */}
        <div className="w-60 border-r border-zinc-200 dark:border-zinc-800 p-4 space-y-5 shrink-0 bg-zinc-50/70 dark:bg-zinc-950/40 overflow-y-auto custom-scrollbar">
          {/* Repositories Group */}
          <div className="space-y-1">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 px-2.5 block mb-1.5">
              Repositories
            </span>
            {[
              { id: 'kb', label: 'Knowledge Base', icon: BookOpen, count: kbArticles.length },
              { id: 'drive', label: 'Aurora Drive', icon: HardDrive, count: driveDocs.length },
              { id: 'apps', label: 'Apps & Reports', icon: BarChart2, count: appSources.length }
            ].map((nav) => {
              const IconComp = nav.icon;
              const isActive = activeTab === nav.id;

              return (
                <button
                  key={nav.id}
                  onClick={() => setActiveTab(nav.id as any)}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center justify-between group cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <IconComp size={15} className={isActive ? 'text-white' : 'text-indigo-500 dark:text-indigo-400'} />
                    <span>{nav.label}</span>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] rounded-full font-medium ${
                    isActive ? 'bg-white/20 text-white' : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}>
                    {nav.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* External & Local Inputs Group */}
          <div className="space-y-1 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 px-2.5 block mb-1.5">
              External &amp; Local
            </span>
            {[
              { id: 'website', label: 'Web Link', icon: Globe },
              { id: 'upload', label: 'Local File Upload', icon: Upload }
            ].map((nav) => {
              const IconComp = nav.icon;
              const isActive = activeTab === nav.id;

              return (
                <button
                  key={nav.id}
                  onClick={() => setActiveTab(nav.id as any)}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2.5 group cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <IconComp size={15} className={isActive ? 'text-white' : 'text-sky-500 dark:text-sky-400'} />
                  <span>{nav.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 p-6 space-y-4 overflow-y-auto custom-scrollbar">
          {/* Repository Search Bar Header */}
          {activeTab !== 'upload' && activeTab !== 'website' && (
            <div className="relative w-full shrink-0">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
              <input
                type="text"
                placeholder={`Search ${activeTab === 'kb' ? 'Knowledge Base' : activeTab === 'drive' ? 'Aurora Drive' : 'Apps & Reports'} sources...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-8 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          {/* Active Tab Body Content */}
          {activeTab === 'website' ? (
            <form onSubmit={handleImportAction} className="border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5 bg-zinc-50/70 dark:bg-zinc-950/40">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-500/20">
                  <Globe size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Add Website or Online Documentation Link</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Ground solution architecture on external web specs, API guides, or online documentation pages.
                  </p>
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <div>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5 flex items-center gap-1.5">
                    <Link2 size={13} className="text-sky-600 dark:text-sky-400" /> Website URL <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="url"
                    required
                    disabled={isFetchingUrl}
                    value={webUrl}
                    onChange={(e) => {
                      setWebUrl(e.target.value);
                      if (webError) setWebError(null);
                    }}
                    placeholder="https://docs.stripe.com/api or https://en.wikipedia.org/wiki/..."
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-sky-500 transition-colors disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Source Name / Title <span className="text-zinc-400 dark:text-zinc-500 font-normal">(Optional — auto-detected from page)</span>
                  </label>
                  <input
                    type="text"
                    disabled={isFetchingUrl}
                    value={webTitle}
                    onChange={(e) => setWebTitle(e.target.value)}
                    placeholder="e.g. Stripe API Integration Reference"
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-sky-500 transition-colors disabled:opacity-60"
                  />
                </div>

                {webError && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircle size={14} className="shrink-0 mt-0.5" />
                    <span>{webError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 pt-1">
                  <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Fetched read-only on the server with private-network blocking and prompt-injection isolation.</span>
                </div>
              </div>
            </form>
          ) : activeTab === 'upload' ? (
            <div className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-2xl p-10 text-center flex flex-col items-center justify-center space-y-4 hover:border-indigo-500 dark:hover:border-indigo-400 transition-colors bg-zinc-50/70 dark:bg-zinc-950/40 my-auto">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Upload size={24} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Upload Specification Documents</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
                  Drag and drop your local DOCX, PDF, PNG wireframes, TXT, or JSON files.
                </p>
              </div>
              <label className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs shadow-sm transition-colors cursor-pointer">
                <span>Browse Local Files</span>
                <input
                  type="file"
                  className="hidden"
                  multiple
                  accept=".docx,.doc,.pdf,.png,.jpg,.jpeg,.txt,.md,.json"
                  onChange={(e) => {
                    if (e.target.files) {
                      onAddLocalFiles(e.target.files);
                      onClose();
                    }
                  }}
                />
              </label>
            </div>
          ) : (
            <div className="space-y-2.5">
              {(() => {
                let items: AppContextItem[] = [];
                if (activeTab === 'kb') items = kbArticles;
                else if (activeTab === 'drive') items = driveDocs;
                else items = appSources;

                const filtered = items.filter(item => 
                  item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  item.typeLabel.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  item.content.toLowerCase().includes(searchQuery.toLowerCase())
                );

                if (filtered.length === 0) {
                  return (
                    <div className="text-center py-12 text-zinc-500 dark:text-zinc-400 text-xs">
                      No context items found for &quot;{searchQuery}&quot;.
                    </div>
                  );
                }

                return filtered.map((item) => {
                  const isSelected = selectedItemIds.includes(item.id);

                  return (
                    <div
                      key={item.id}
                      onClick={() => handleToggleItem(item.id)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                        isSelected
                          ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-400 dark:border-indigo-500/50 text-zinc-900 dark:text-white shadow-xs'
                          : 'bg-zinc-50/60 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/40'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`p-2 rounded-xl border shrink-0 ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                        }`}>
                          {activeTab === 'kb' ? <BookOpen size={16} /> : activeTab === 'drive' ? <HardDrive size={16} /> : <BarChart2 size={16} />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{item.title}</h4>
                            <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 shrink-0">
                              {item.typeLabel}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-1 leading-relaxed">
                            {item.content}
                          </p>
                        </div>
                      </div>

                      <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ml-3 ${
                        isSelected ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-zinc-300 dark:border-zinc-700'
                      }`}>
                        {isSelected && <Check size={12} />}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      </div>

      {/* Modal Footer */}
      {activeTab !== 'upload' && (
        <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-white dark:bg-zinc-900 shrink-0">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {activeTab === 'website'
              ? (webUrl.trim() ? '1 web link ready' : '0 item(s) selected')
              : `${selectedItemIds.length} item(s) selected`}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleImportAction()}
              disabled={isFetchingUrl || (activeTab === 'website' ? !webUrl.trim() : selectedItemIds.length === 0)}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-medium transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              {isFetchingUrl ? (
                <>
                  <AuroraSpinner size={14} />
                  <span>Fetching...</span>
                </>
              ) : (
                <>
                  <Plus size={14} />
                  <span>Import</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </AuroraModal>
  );
};
