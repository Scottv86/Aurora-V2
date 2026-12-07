import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Circle,
  Square,
  Video,
  MousePointerClick,
  Plus,
  Trash2,
  Save,
  Globe,
  Layers,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';
import {
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
} from '../../Settings/ConfigurePrimitives';
import { testingApi } from '../../../services/testingService';
import type {
  TestCaseMode,
  TestRecordingTimestamp,
  TestStep,
  TestStepLocator,
  TestSuite,
  TestTargetType,
} from '../../../types/testing';

function resolveElementLocator(el: HTMLElement): { locator: TestStepLocator; friendlyName: string } {
  const auroraFieldKey = el.getAttribute('data-aurora-field') || el.getAttribute('name') || undefined;
  const dataTestId = el.getAttribute('data-testid') || undefined;
  const ariaLabel = el.getAttribute('aria-label') || undefined;
  const placeholder = (el as HTMLInputElement).placeholder || undefined;
  const textContent = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);

  let labelText = ariaLabel || placeholder;
  if (!labelText && el.id) {
    const labelEl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (labelEl?.textContent) labelText = labelEl.textContent.trim().slice(0, 50);
  }
  if (!labelText && textContent) {
    labelText = textContent;
  }

  const tag = el.tagName.toLowerCase();
  const ariaRole =
    el.getAttribute('role') ||
    (tag === 'button' ? 'button' : tag === 'a' ? 'link' : tag === 'select' ? 'combobox' : tag === 'input' || tag === 'textarea' ? 'textbox' : undefined);

  const cssFallback = el.id
    ? `#${el.id}`
    : auroraFieldKey
      ? `${tag}[name="${auroraFieldKey}"]`
      : dataTestId
        ? `[data-testid="${dataTestId}"]`
        : tag;

  const friendlyName = labelText || auroraFieldKey || dataTestId || tag;

  return {
    locator: {
      auroraFieldKey,
      dataTestId,
      ariaRole,
      ariaName: ariaLabel,
      label: labelText,
      cssFallback,
    },
    friendlyName,
  };
}

interface CapturedStep extends TestStep {
  offsetMs: number;
}

interface ProcessRecorderPanelProps {
  token: string;
  tenantId: string;
  suites: TestSuite[];
  compact?: boolean;
  onSaved?: () => void;
}

export const ProcessRecorderPanel: React.FC<ProcessRecorderPanelProps> = ({
  token,
  tenantId,
  suites,
  compact = false,
  onSaved,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [captureVideo, setCaptureVideo] = useState(true);
  const [captureDom, setCaptureDom] = useState(true);
  const [targetType, setTargetType] = useState<TestTargetType>('AURORA_APP');
  const [externalUrl, setExternalUrl] = useState('');

  const [steps, setSteps] = useState<CapturedStep[]>([]);
  const [manualStepNote, setManualStepNote] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Save form
  const [saveTitle, setSaveTitle] = useState('');
  const [targetSuiteId, setTargetSuiteId] = useState(suites[0]?.id || '__NEW__');
  const [newSuiteName, setNewSuiteName] = useState('');
  const [saveMode, setSaveMode] = useState<TestCaseMode>('AUTOMATED_UI');
  const [saving, setSaving] = useState(false);

  const startTimeRef = useRef<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const lastPathRef = useRef<string>(window.location.pathname);

  useEffect(() => {
    if ((!targetSuiteId || targetSuiteId === '__NEW__') && suites.length > 0 && !newSuiteName) {
      setTargetSuiteId(suites[0].id);
    }
  }, [suites, targetSuiteId, newSuiteName]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
      if (captureDom && targetType === 'AURORA_APP' && window.location.pathname !== lastPathRef.current) {
        const nextPath = window.location.pathname;
        lastPathRef.current = nextPath;
        const offsetMs = Date.now() - startTimeRef.current;
        setSteps((prev) => [
          ...prev,
          {
            id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            action: 'NAVIGATE',
            url: nextPath,
            instruction: `Navigate to ${nextPath}`,
            offsetMs,
          },
        ]);
      }
    }, 350);
    return () => clearInterval(timer);
  }, [isRecording, captureDom, targetType]);

  // DOM listeners for Aurora same-origin step capture
  useEffect(() => {
    if (!isRecording || !captureDom || targetType !== 'AURORA_APP') return;

    const isInsideRecorder = (node: EventTarget | null) => {
      return node instanceof HTMLElement && Boolean(node.closest('[data-aurora-recorder-ui="true"]'));
    };

    const handleClick = (e: MouseEvent) => {
      if (isInsideRecorder(e.target)) return;
      const el = (e.target as HTMLElement)?.closest('button, a, [role="button"], input[type="checkbox"], input[type="radio"], [data-testid]') as HTMLElement | null;
      if (!el) return;

      const { locator, friendlyName } = resolveElementLocator(el);
      const offsetMs = Date.now() - startTimeRef.current;
      setSteps((prev) => [
        ...prev,
        {
          id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          action: 'CLICK',
          target: locator,
          instruction: `Click "${friendlyName}"`,
          offsetMs,
        },
      ]);
    };

    const handleChange = (e: Event) => {
      if (isInsideRecorder(e.target)) return;
      const el = e.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
      if (!el || !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return;

      const { locator, friendlyName } = resolveElementLocator(el);
      const isPassword = el instanceof HTMLInputElement && el.type === 'password';
      const val = isPassword ? '{{secret.password}}' : el.value;
      const action = el.tagName === 'SELECT' ? 'SELECT' : 'FILL';
      const offsetMs = Date.now() - startTimeRef.current;

      setSteps((prev) => [
        ...prev,
        {
          id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          action,
          target: locator,
          value: val,
          instruction:
            action === 'SELECT'
              ? `Select "${val}" in ${friendlyName}`
              : isPassword
                ? `Enter password into ${friendlyName}`
                : `Enter "${val.slice(0, 30)}" into ${friendlyName}`,
          offsetMs,
        },
      ]);
    };

    document.addEventListener('click', handleClick, true);
    document.addEventListener('change', handleChange, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('change', handleChange, true);
    };
  }, [isRecording, captureDom, targetType]);

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const startRecording = async () => {
    setRecordedBlob(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setSteps([]);
    setElapsedMs(0);
    lastPathRef.current = window.location.pathname;
    startTimeRef.current = Date.now();

    if (captureVideo) {
      try {
        const displayOptions: any = {
          video: { frameRate: { ideal: 15, max: 30 } },
          audio: false,
          selfBrowserSurface: 'include',
          ...(targetType === 'AURORA_APP' ? { preferCurrentTab: true } : {}),
        };
        const stream = await navigator.mediaDevices.getDisplayMedia(displayOptions);
        mediaStreamRef.current = stream;
        chunksRef.current = [];
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        const recorder = new MediaRecorder(stream, { mimeType });
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: 'video/webm' });
          if (blob.size > 0) {
            setRecordedBlob(blob);
            setPreviewUrl(URL.createObjectURL(blob));
          }
        };
        stream.getVideoTracks()[0].onended = () => {
          stopRecording();
        };
        recorder.start(1000);
        mediaRecorderRef.current = recorder;
      } catch (err: any) {
        toast.error(err?.message || 'Screen capture was cancelled; recording DOM steps only.');
      }
    }

    // Initial navigation step
    setSteps([
      {
        id: `rec_start_${Date.now()}`,
        action: 'NAVIGATE',
        url: targetType === 'EXTERNAL_URL' ? externalUrl || 'https://' : window.location.pathname,
        instruction:
          targetType === 'EXTERNAL_URL'
            ? `Open external website ${externalUrl || '(specified tab)'}`
            : `Start on ${window.location.pathname}`,
        offsetMs: 0,
      },
    ]);

    setIsRecording(true);
    toast.success('Process recording started — interact with Aurora or mark steps manually.');
  };

  const addManualStepMarker = () => {
    if (!manualStepNote.trim()) return;
    const offsetMs = isRecording ? Date.now() - startTimeRef.current : elapsedMs;
    setSteps((prev) => [
      ...prev,
      {
        id: `rec_manual_${Date.now()}`,
        action: 'MANUAL_CHECK',
        instruction: manualStepNote.trim(),
        offsetMs,
      },
    ]);
    setManualStepNote('');
  };

  const handleSaveRecording = async () => {
    if (!saveTitle.trim()) {
      toast.error('Enter a title for this recorded process / test case.');
      return;
    }
    setSaving(true);
    try {
      let resolvedSuiteId = targetSuiteId;
      let createdCaseId: string | undefined;

      // 0. If user chose "+ Create New Suite", create it inline right here
      if (resolvedSuiteId === '__NEW__') {
        const suiteName = newSuiteName.trim() || `${saveTitle.trim()} Suite`;
        const createdSuite = await testingApi.createSuite(token, tenantId, {
          name: suiteName,
          category: 'Recorded Flows',
          targetType,
          baseUrl: targetType === 'EXTERNAL_URL' ? externalUrl || undefined : undefined,
        });
        resolvedSuiteId = createdSuite.id;
      }

      // 1. Optionally save as a Test Case inside the chosen suite
      if (resolvedSuiteId) {
        const cleanSteps: TestStep[] = steps.map(({ offsetMs: _offset, ...st }) => st);
        const tc = await testingApi.createCase(token, tenantId, resolvedSuiteId, {
          title: saveTitle.trim(),
          mode: saveMode,
          priority: 'MEDIUM',
          steps: cleanSteps,
          tags: ['recorded'],
        });
        createdCaseId = tc.id;
      }

      // 2. Save TestRecording metadata + step timestamps
      const stepTimestamps: TestRecordingTimestamp[] = steps.map((s, idx) => ({
        stepIndex: idx,
        label: s.instruction,
        offsetMs: s.offsetMs,
      }));

      const rec = await testingApi.createRecording(token, tenantId, {
        title: saveTitle.trim(),
        testCaseId: createdCaseId,
        targetType,
        targetUrl: targetType === 'EXTERNAL_URL' ? externalUrl || undefined : window.location.pathname,
        durationMs: elapsedMs,
        stepTimestamps,
        viewport: { width: window.innerWidth, height: window.innerHeight },
      });

      // 3. Upload WebM video blob if captured
      if (recordedBlob && recordedBlob.size > 0) {
        await testingApi.uploadRecordingMedia(token, tenantId, rec.id, recordedBlob);
      }

      toast.success(
        createdCaseId
          ? `Saved "${saveTitle.trim()}" as Test Case + Recording!`
          : `Saved recording "${saveTitle.trim()}"!`
      );
      setSaveTitle('');
      setNewSuiteName('');
      setSteps([]);
      setRecordedBlob(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      onSaved?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save recording');
    } finally {
      setSaving(false);
    }
  };

  const formatTimer = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div data-aurora-recorder-ui="true" className={cn('space-y-3', !compact && 'space-y-4')}>
      {/* Recorder Controls */}
      <div className={cn('rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3', compact ? 'p-3' : 'p-4')}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                isRecording ? 'bg-rose-500 animate-pulse' : 'bg-zinc-300 dark:bg-zinc-700'
              )}
            />
            <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
              {isRecording ? `Recording · ${formatTimer(elapsedMs)}` : 'Process Recorder'}
            </span>
          </div>

          {!isRecording ? (
            <button
              type="button"
              onClick={startRecording}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0 whitespace-nowrap"
            >
              <Circle size={11} className="fill-white" />
              <span>Record</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Square size={11} className="fill-current" />
              <span>Stop</span>
            </button>
          )}
        </div>

        {!isRecording && (
          <div className={cn('space-y-2.5', !compact && 'grid grid-cols-1 sm:grid-cols-2 gap-3 space-y-0 pt-1')}>
            {/* Clean Segmented Target Switch */}
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80">
              <button
                type="button"
                onClick={() => setTargetType('AURORA_APP')}
                className={cn(
                  'px-2.5 py-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors',
                  targetType === 'AURORA_APP'
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <Layers size={12} className="shrink-0" />
                <span>Aurora App</span>
              </button>
              <button
                type="button"
                onClick={() => setTargetType('EXTERNAL_URL')}
                className={cn(
                  'px-2.5 py-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors',
                  targetType === 'EXTERNAL_URL'
                    ? 'bg-white dark:bg-zinc-900 text-sky-600 dark:text-sky-400 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <Globe size={12} className="shrink-0" />
                <span>External Tab</span>
              </button>
            </div>

            {/* Capture Toggles */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
              <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={captureVideo}
                  onChange={(e) => setCaptureVideo(e.target.checked)}
                  className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                />
                <Video size={12} className="shrink-0" />
                <span>WebM Video</span>
              </label>
              {targetType === 'AURORA_APP' && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={captureDom}
                    onChange={(e) => setCaptureDom(e.target.checked)}
                    className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <MousePointerClick size={12} className="shrink-0" />
                  <span>Auto DOM Steps</span>
                </label>
              )}
            </div>

            {targetType === 'EXTERNAL_URL' && (
              <div className={cn(!compact && 'sm:col-span-2')}>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://portal.vendor.com"
                  className={cn(CONFIGURE_INPUT, 'py-1.5 text-xs font-mono')}
                />
              </div>
            )}
          </div>
        )}

        {/* Manual Step Marker (great for External Websites or UAT narration) */}
        <div className="flex items-center gap-1.5 pt-1">
          <input
            type="text"
            value={manualStepNote}
            onChange={(e) => setManualStepNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addManualStepMarker();
              }
            }}
            placeholder="Add step marker or note..."
            className={cn(CONFIGURE_INPUT, 'flex-1 min-w-0 py-1.5 text-xs')}
          />
          <button
            type="button"
            onClick={addManualStepMarker}
            className={cn(CONFIGURE_SECONDARY_BTN, 'py-1.5 px-2.5 gap-1 text-xs shrink-0 whitespace-nowrap')}
            title="Add manual step marker"
          >
            <Plus size={12} />
            <span>{compact ? 'Mark' : 'Mark Step'}</span>
          </button>
        </div>
      </div>

      {/* Live Captured Steps */}
      <div className={cn('rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2.5', compact ? 'p-3' : 'p-4')}>
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Captured Steps ({steps.length})
          </h4>
          {steps.length > 0 && !isRecording && (
            <button
              type="button"
              onClick={() => setSteps([])}
              className="text-[11px] text-zinc-400 hover:text-rose-500 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {steps.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4 text-center">
            Click <strong>Start Recording</strong> and walk through your workflow. Dock QA Hub to the side pane to capture clicks across any Aurora screen.
          </p>
        ) : (
          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
            {steps.map((s, idx) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-mono text-zinc-400 shrink-0 flex items-center gap-0.5">
                    <Clock size={10} />
                    {formatTimer(s.offsetMs)}
                  </span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                    {s.action}
                  </span>
                  <span className="truncate text-zinc-800 dark:text-zinc-200">{s.instruction}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSteps((prev) => prev.filter((item) => item.id !== s.id))}
                  className="text-zinc-400 hover:text-rose-500 cursor-pointer shrink-0"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Video Preview + Save Panel */}
      {!isRecording && (steps.length > 0 || recordedBlob) && (
        <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-500/5 p-4 space-y-3">
          {previewUrl && (
            <video
              src={previewUrl}
              controls
              className="w-full max-h-48 rounded-lg bg-black border border-zinc-200 dark:border-zinc-800"
            />
          )}

          <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <CheckCircle2 size={14} />
            <span>Save Recording & Convert to Test Case</span>
          </div>

          <div className={cn('grid gap-2', compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2')}>
            <input
              type="text"
              value={saveTitle}
              onChange={(e) => setSaveTitle(e.target.value)}
              placeholder="Title (e.g. Create & Approve Purchase Order)"
              className={cn(CONFIGURE_INPUT, !compact && 'sm:col-span-2', 'text-xs')}
            />
            <select
              value={targetSuiteId}
              onChange={(e) => setTargetSuiteId(e.target.value)}
              className={cn(CONFIGURE_INPUT, 'text-xs')}
            >
              <option value="__NEW__">+ Create New Test Suite</option>
              {suites.map((s) => (
                <option key={s.id} value={s.id}>
                  Suite: {s.name}
                </option>
              ))}
              <option value="">Save Recording Only (No Test Case)</option>
            </select>
            {targetSuiteId === '__NEW__' && (
              <input
                type="text"
                value={newSuiteName}
                onChange={(e) => setNewSuiteName(e.target.value)}
                placeholder="New suite name (optional — defaults to title)"
                className={cn(CONFIGURE_INPUT, !compact && 'sm:col-span-2', 'text-xs')}
              />
            )}
            <select
              value={saveMode}
              onChange={(e) => setSaveMode(e.target.value as TestCaseMode)}
              className={cn(CONFIGURE_INPUT, 'text-xs')}
            >
              <option value="AUTOMATED_UI">Save as Automated UI Case</option>
              <option value="MANUAL">Save as Manual UAT Checklist</option>
              <option value="HYBRID">Save as Hybrid Case</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                if (previewUrl) URL.revokeObjectURL(previewUrl);
                setPreviewUrl(null);
                setRecordedBlob(null);
                setSteps([]);
                setSaveTitle('');
                setElapsedMs(0);
                toast.info('Recording discarded');
              }}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Discard</span>
            </button>

            <button
              type="button"
              disabled={saving || !saveTitle.trim()}
              onClick={handleSaveRecording}
              className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5')}
            >
              <Save size={13} />
              <span>{saving ? 'Uploading & Saving...' : 'Save to Test Studio'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
