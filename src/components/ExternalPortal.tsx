import {
  Sparkles,
  Search,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { API_BASE_URL } from '../config';
import { FormRenderer } from './Builders/FormBuilder/FormRenderer';
import { toast } from 'sonner';
import { PageLoader } from './UI/PageLoader';

export const ExternalPortal = () => {
  const { formId: routeFormId } = useParams<{ formId?: string }>();
  const [view, setView] = useState<'SUBMIT' | 'TRACK'>('SUBMIT');

  // URL Query Parameters
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const urlModuleId = params.get('moduleId');
  const urlFormId = routeFormId || params.get('formId');
  const isMinimalEmbed = params.get('minimal') === 'true';
  const prefillToken = params.get('prefillToken') || undefined;

  // Dynamic public form state
  const [moduleData, setModuleData] = useState<any | null>(null);
  const [publicForm, setPublicForm] = useState<any | null>(null);
  const [brandKit, setBrandKit] = useState<any | null>(null);
  const [globalLists, setGlobalLists] = useState<Record<string, any[]>>({});
  const [prefillData, setPrefillData] = useState<Record<string, any> | undefined>(undefined);
  const [loadingForm, setLoadingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Real Status Tracker state
  const [trackRefInput, setTrackRefInput] = useState('');
  const [tracking, setTracking] = useState(false);
  const [trackResult, setTrackResult] = useState<any | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  useEffect(() => {
    if (!urlModuleId && !urlFormId) {
      setFormError('No form link was provided. Please check the URL and try again.');
      return;
    }

    const loadPublicForm = async () => {
      setLoadingForm(true);
      setFormError(null);
      try {
        if (urlFormId) {
          const qs = prefillToken ? `?prefillToken=${encodeURIComponent(prefillToken)}` : '';
          const directRes = await fetch(`${API_BASE_URL}/api/public/forms/${encodeURIComponent(urlFormId)}${qs}`);
          if (directRes.ok) {
            const payload = await directRes.json();
            if (payload.form) {
              setPublicForm(payload.form);
              setModuleData(payload.module || null);
              setBrandKit(payload.brand || null);
              setGlobalLists(payload.globalLists || {});
              if (payload.prefill?.data) {
                setPrefillData(payload.prefill.data);
              }
              return;
            }
          } else {
            const errJson = await directRes.json().catch(() => ({}));
            throw new Error(errJson.error || 'This form is unavailable or not currently published.');
          }
        }

        if (urlModuleId) {
          const res = await fetch(`${API_BASE_URL}/api/public/modules/${encodeURIComponent(urlModuleId)}`);
          if (!res.ok) {
            throw new Error('This form is unavailable or not currently published.');
          }
          const data = await res.json();
          setModuleData(data);
          const form = urlFormId
            ? data.forms?.find((f: any) => f.id === urlFormId)
            : data.forms?.find((f: any) => f.usage === 'public_link' || f.usage === 'portal_site');
          if (!form) {
            throw new Error('No published public form was found for this link.');
          }
          setPublicForm(form);
        }
      } catch (err: any) {
        setFormError(err?.message || 'Unable to load this form.');
      } finally {
        setLoadingForm(false);
      }
    };

    loadPublicForm();
  }, [urlModuleId, urlFormId, prefillToken]);

  const handleTrackStatus = async () => {
    const ref = trackRefInput.trim();
    if (!ref) {
      toast.error('Please enter your reference number.');
      return;
    }
    const targetFormId = publicForm?.id || urlFormId;
    if (!targetFormId) return;

    setTracking(true);
    setTrackError(null);
    setTrackResult(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/public/forms/${encodeURIComponent(targetFormId)}/track/${encodeURIComponent(ref)}`
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Reference number not found.');
      }
      setTrackResult(await res.json());
    } catch (err: any) {
      setTrackError(err?.message || 'Could not find a submission with that reference.');
    } finally {
      setTracking(false);
    }
  };

  const allowTracking = Boolean(publicForm?.settings?.publicAccess?.allowStatusTracking);
  const accentColor = brandKit?.primaryColor || publicForm?.settings?.theme?.accentColor || '#4f46e5';
  const portalTitle = brandKit?.name || moduleData?.name || publicForm?.name || 'Online Form';

  return (
    <div
      className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
      style={{ ['--aurora-form-accent' as any]: accentColor }}
    >
      {!isMinimalEmbed && (
        <nav className="h-14 border-b border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-xl flex items-center justify-between px-6 sticky top-0 z-50">
          <div className="flex items-center gap-2.5">
            {brandKit?.logoUrl ? (
              <img src={brandKit.logoUrl} alt={portalTitle} className="h-7 w-auto object-contain" />
            ) : (
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                style={{ backgroundColor: accentColor }}
              >
                <Sparkles size={15} />
              </div>
            )}
            <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-white">
              {portalTitle}
            </span>
          </div>

          {allowTracking && (
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setView('SUBMIT')}
                className={cn(
                  'text-xs font-medium transition-colors cursor-pointer',
                  view === 'SUBMIT'
                    ? 'text-zinc-900 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                )}
              >
                Form
              </button>
              <button
                type="button"
                onClick={() => setView('TRACK')}
                className={cn(
                  'text-xs font-medium transition-colors cursor-pointer',
                  view === 'TRACK'
                    ? 'text-zinc-900 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                )}
              >
                Track Status
              </button>
            </div>
          )}
        </nav>
      )}

      <main className={cn('max-w-3xl mx-auto px-4 sm:px-6', isMinimalEmbed ? 'py-4' : 'py-10')}>
        <AnimatePresence mode="wait">
          {view === 'SUBMIT' ? (
            <motion.div
              key="submit"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
            >
              {loadingForm ? (
                <PageLoader variant="compact" label="Loading form..." className="py-20" />
              ) : formError ? (
                <div className="p-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl text-center space-y-3 max-w-md mx-auto">
                  <AlertCircle className="mx-auto text-rose-500" size={28} />
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Form Unavailable</h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{formError}</p>
                </div>
              ) : publicForm ? (
                <FormRenderer
                  form={publicForm}
                  moduleLayout={moduleData?.layout || []}
                  initialPrefillData={prefillData}
                  prefillToken={prefillToken}
                  brand={brandKit}
                  globalLists={globalLists}
                />
              ) : null}
            </motion.div>
          ) : (
            <motion.div
              key="track"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="space-y-6"
            >
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold text-zinc-900 dark:text-white">
                  Track Submission Status
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Enter the reference number from your confirmation receipt to check its current status.
                </p>
              </div>

              <div className="flex gap-2.5">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                  <input
                    type="text"
                    value={trackRefInput}
                    onChange={(e) => setTrackRefInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleTrackStatus()}
                    placeholder="e.g. SUB-1001"
                    className="w-full h-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-10 pr-3.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                </div>
                <button
                  type="button"
                  disabled={tracking}
                  onClick={handleTrackStatus}
                  className="px-5 h-10 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-medium transition-colors cursor-pointer"
                >
                  {tracking ? 'Checking...' : 'Check Status'}
                </button>
              </div>

              {trackError && (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{trackError}</span>
                </div>
              )}

              {trackResult && (
                <div className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={16} className="text-emerald-500" />
                      <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-white">
                        {trackResult.customerRef}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                      {trackResult.status}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Clock size={13} />
                    <span>
                      Submitted {trackResult.submittedAt ? new Date(trackResult.submittedAt).toLocaleString() : 'recently'} · {trackResult.formName}
                    </span>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};
