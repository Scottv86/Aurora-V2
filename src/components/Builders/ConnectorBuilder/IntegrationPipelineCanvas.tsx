import React from 'react';
import {
  Play,
  ShieldCheck,
  AlertTriangle,
  Globe,
  SlidersHorizontal,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ArrowDown,
  Lock,
} from 'lucide-react';
import { clsx } from 'clsx';
import { AuroraSpinner } from '../../UI/Primitives';
import { VisualFieldMapper } from './VisualFieldMapper';

export type PipelineStageId = 'inputs' | 'auth' | 'endpoint' | 'mapping';

export interface IntegrationPipelineCanvasProps {
  connector: any;
  activeConnector?: any;
  selectedStage: PipelineStageId;
  onSelectStage: (stage: PipelineStageId) => void;
  selectedActionId?: string;
  onRunQuickTest: () => void;
  isTesting: boolean;
  lastTestResult: any;
  // Field mapper props
  dataModules: any[];
  selectedModuleId: string;
  onSelectModuleId: (id: string) => void;
  mappings: Record<string, string>;
  onChangeMappings: (next: Record<string, string>) => void;
  onSaveMapping: () => Promise<void>;
  savingMapping: boolean;
}

const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  POST: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  PUT: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  PATCH: 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30',
  DELETE: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
};

function renderUrlWithTokens(url: string) {
  if (!url) {
    return <span className="text-zinc-400 italic">No endpoint URL configured — click to set</span>;
  }
  const parts = url.split(/(\{\{[^}]+\}\})/g);
  return parts.map((part, i) =>
    part.startsWith('{{') && part.endsWith('}}') ? (
      <span
        key={i}
        className="mx-0.5 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-semibold"
      >
        {part}
      </span>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

const FlowConnectorArrow: React.FC<{ state: 'idle' | 'running' | 'ok' | 'error' }> = ({ state }) => (
  <div className="flex flex-col items-center py-1 select-none">
    <div
      className={clsx(
        'w-0.5 h-6 transition-colors',
        state === 'running'
          ? 'bg-indigo-500 animate-pulse'
          : state === 'ok'
            ? 'bg-emerald-400 dark:bg-emerald-500/70'
            : state === 'error'
              ? 'bg-rose-400 dark:bg-rose-500/70'
              : 'bg-zinc-200 dark:bg-zinc-800'
      )}
    />
    <ArrowDown
      size={13}
      className={clsx(
        '-mt-1 transition-colors',
        state === 'running'
          ? 'text-indigo-500 animate-bounce'
          : state === 'ok'
            ? 'text-emerald-500'
            : state === 'error'
              ? 'text-rose-500'
              : 'text-zinc-300 dark:text-zinc-700'
      )}
    />
  </div>
);

export const IntegrationPipelineCanvas: React.FC<IntegrationPipelineCanvasProps> = ({
  connector,
  activeConnector,
  selectedStage,
  onSelectStage,
  selectedActionId,
  onRunQuickTest,
  isTesting,
  lastTestResult,
  dataModules,
  selectedModuleId,
  onSelectModuleId,
  mappings,
  onChangeMappings,
  onSaveMapping,
  savingMapping,
}) => {
  const actions: any[] = connector?.config?.actions || [];
  const activeAction = selectedActionId
    ? actions.find((a) => a.id === selectedActionId) || actions[0]
    : actions[0];

  const method = (activeAction?.method || connector?.config?.method || connector?.ioSchema?.method || 'GET').toUpperCase();
  const url = activeAction?.url || connector?.config?.url || connector?.ioSchema?.endpointUrl || '';
  const inputs: any[] =
    (activeAction?.inputs && activeAction.inputs.length > 0 ? activeAction.inputs : connector?.ioSchema?.inputs) || [];
  const outputs: any[] =
    (activeAction?.outputs && activeAction.outputs.length > 0 ? activeAction.outputs : connector?.ioSchema?.outputs) || [];

  const configFields: any[] = connector?.ioSchema?.config || [];
  const savedSecretsCount = activeConnector?.secrets?.length || 0;
  const authType = connector?.config?.auth?.type || connector?.ioSchema?.authType || (configFields.length > 0 ? 'apikey' : 'none');
  const needsCredentials = configFields.length > 0 && savedSecretsCount === 0;

  const maxRetries = connector?.config?.retryPolicy?.maxRetries ?? 2;
  const timeoutSec = Math.round((connector?.config?.retryPolicy?.timeoutMs ?? 15000) / 1000);

  const flowState: 'idle' | 'running' | 'ok' | 'error' = isTesting
    ? 'running'
    : lastTestResult
      ? lastTestResult._ok
        ? 'ok'
        : 'error'
      : 'idle';

  const sampleObject =
    lastTestResult?._ok && lastTestResult?.data && typeof lastTestResult.data === 'object'
      ? Array.isArray(lastTestResult.data)
        ? lastTestResult.data[0]
        : lastTestResult.data
      : null;

  return (
    <div
      className="flex-1 overflow-y-auto p-6 lg:p-10 bg-zinc-50 dark:bg-zinc-950"
      style={{
        backgroundImage:
          'radial-gradient(circle, rgba(161,161,170,0.22) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      <div className="max-w-3xl mx-auto pb-16">
        {/* STAGE 1: INPUTS & PARAMETERS */}
        <div
          onClick={() => onSelectStage('inputs')}
          className={clsx(
            'bg-white dark:bg-zinc-900 rounded-2xl border p-4 transition-all cursor-pointer shadow-xs',
            selectedStage === 'inputs'
              ? 'border-indigo-500 ring-2 ring-indigo-500/15'
              : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-500/15 border border-sky-200/70 dark:border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <SlidersHorizontal size={14} />
              </div>
              <div>
                <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                  1. Trigger Inputs &amp; Parameters
                </span>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Values supplied by Module lookups, Automations, Workflows, or test runs.
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
              {inputs.length} {inputs.length === 1 ? 'input' : 'inputs'}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {inputs.length === 0 ? (
              <span className="text-[11px] text-zinc-400 italic">
                No runtime inputs — click to add parameters in the Inspector.
              </span>
            ) : (
              inputs.map((inp: any) => (
                <span
                  key={inp.name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px]"
                >
                  <span className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                    {`{{${inp.name}}}`}
                  </span>
                  <span className="text-zinc-400">{inp.type || 'string'}</span>
                  {inp.required && <span className="text-rose-500 font-semibold">*</span>}
                </span>
              ))
            )}
          </div>
        </div>

        <FlowConnectorArrow state={flowState} />

        {/* STAGE 2: AUTH & SECURITY GATE */}
        <div
          onClick={() => onSelectStage('auth')}
          className={clsx(
            'bg-white dark:bg-zinc-900 rounded-2xl border p-4 transition-all cursor-pointer shadow-xs',
            selectedStage === 'auth'
              ? 'border-indigo-500 ring-2 ring-indigo-500/15'
              : needsCredentials
                ? 'border-amber-300 dark:border-amber-700/70 hover:border-amber-400'
                : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={clsx(
                  'w-7 h-7 rounded-lg border flex items-center justify-center',
                  needsCredentials
                    ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400'
                    : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                )}
              >
                <Lock size={14} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                    2. Authentication &amp; Resilience Gate
                  </span>
                  {needsCredentials ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      <AlertTriangle size={10} />
                      Credentials required
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 size={10} />
                      {savedSecretsCount > 0 ? `${savedSecretsCount} encrypted` : 'Ready'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  AES-256-GCM credential vault · SSRF-guarded outbound proxy · Automatic log redaction
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium capitalize">
                {String(authType).replace(/_/g, ' ')}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                <RefreshCw size={10} />
                {maxRetries} retries · {timeoutSec}s
              </span>
            </div>
          </div>
        </div>

        <FlowConnectorArrow state={flowState} />

        {/* STAGE 3: HTTP REQUEST / EXTERNAL API */}
        <div
          onClick={() => onSelectStage('endpoint')}
          className={clsx(
            'bg-white dark:bg-zinc-900 rounded-2xl border p-5 transition-all cursor-pointer shadow-xs space-y-3',
            selectedStage === 'endpoint'
              ? 'border-indigo-500 ring-2 ring-indigo-500/15'
              : lastTestResult && !lastTestResult._ok
                ? 'border-rose-300 dark:border-rose-700/70'
                : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Globe size={14} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                    3. External API Request
                  </span>
                  {activeAction && (
                    <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                      {activeAction.name}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Executed server-side through Aurora's encrypted proxy.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              {lastTestResult && (
                <span
                  className={clsx(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-medium',
                    lastTestResult._ok
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  )}
                >
                  {lastTestResult._ok ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                  {lastTestResult._status ? `HTTP ${lastTestResult._status}` : 'Error'}
                  {lastTestResult.durationMs != null ? ` · ${lastTestResult.durationMs}ms` : ''}
                </span>
              )}
              <button
                type="button"
                disabled={isTesting}
                onClick={onRunQuickTest}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                {isTesting ? <AuroraSpinner className="w-3.5 h-3.5" /> : <Play size={12} />}
                <span>{isTesting ? 'Running...' : 'Run Test'}</span>
              </button>
            </div>
          </div>

          {/* Endpoint Bar */}
          <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 font-mono text-xs overflow-x-auto">
            <span
              className={clsx(
                'px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0',
                METHOD_COLORS[method] || METHOD_COLORS.GET
              )}
            >
              {method}
            </span>
            <span className="text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
              {renderUrlWithTokens(url)}
            </span>
          </div>

          {lastTestResult && !lastTestResult._ok && lastTestResult.error && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 font-mono">
              {lastTestResult.error}
            </div>
          )}
        </div>

        <FlowConnectorArrow state={flowState} />

        {/* STAGE 4: VISUAL FIELD MAPPER WITH SVG WIRES */}
        <VisualFieldMapper
          outputs={outputs}
          modules={dataModules}
          selectedModuleId={selectedModuleId}
          onSelectModuleId={onSelectModuleId}
          mappings={mappings}
          onChangeMappings={onChangeMappings}
          onSaveMapping={onSaveMapping}
          savingMapping={savingMapping}
          sampleData={sampleObject}
          isSelected={selectedStage === 'mapping'}
          onSelectStage={() => onSelectStage('mapping')}
        />

        {/* Security footer note */}
        <div className="mt-5 flex items-center justify-center gap-2 text-[11px] text-zinc-400">
          <ShieldCheck size={13} className="text-emerald-500" />
          <span>Click any stage above to configure it in the right Inspector · Secrets are never exposed to the browser</span>
        </div>
      </div>
    </div>
  );
};
