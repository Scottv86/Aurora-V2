import React, { useEffect, useState } from 'react';
import {
  Bot,
  Play,
  Loader2,
  Copy,
  Check,
  AlertCircle,
  Sparkles,
  ArrowDownToLine,
} from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch, interpolateRecordTokens } from './api';
import type { AiAgentBlockConfig, PlatformBlockRuntimeProps } from './types';

export const AiAgentBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  value,
  onChange,
  onUpdateField,
  recordId,
  moduleName,
  recordData,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: AiAgentBlockConfig = (field.aiAgentConfig as AiAgentBlockConfig) || {};
  const agentId = cfg.agentId || '';

  const [customPrompt, setCustomPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<string>(typeof value === 'string' ? value : value?.output || '');
  const [meta, setMeta] = useState<{ model?: string; latencyMs?: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    if (typeof value === 'string' && value) setOutput(value);
    else if (value?.output) setOutput(value.output);
  }, [value]);

  const runAgent = async () => {
    if (!agentId || running) return;
    setRunning(true);
    setError(null);
    setApplied(false);
    try {
      const basePrompt =
        customPrompt.trim() ||
        interpolateRecordTokens(
          cfg.promptTemplate ||
            `Analyze this ${moduleName || 'record'} and provide a concise, actionable assessment.`,
          recordData,
          recordId
        );

      const fullPrompt = `${basePrompt}\n\n[Record Context]\nRecord ID: ${recordId || 'unsaved'}\nFields: ${JSON.stringify(
        recordData || {},
        null,
        2
      ).slice(0, 6000)}`;

      const res = await platformApiFetch<any>(tenantId, `/api/agents/${agentId}/run`, {
        method: 'POST',
        body: JSON.stringify({
          prompt: fullPrompt,
          trigger: 'MODULE_BLOCK',
        }),
      });

      const text =
        res?.reply ||
        res?.output ||
        res?.response ||
        res?.text ||
        (typeof res === 'string' ? res : JSON.stringify(res, null, 2));

      setOutput(text);
      setMeta({ model: res?.model, latencyMs: res?.latencyMs });
      onChange?.({
        agentId,
        output: text,
        ranAt: new Date().toISOString(),
      });
    } catch (e: any) {
      setError(e.message || 'AI Agent execution failed');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (!editMode && cfg.autoRunOnLoad && agentId && !output && recordId) {
      runAgent();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editMode, cfg.autoRunOnLoad, agentId, recordId]);

  const handleCopy = () => {
    if (!output) return;
    navigator.clipboard.writeText(output).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleApplyToField = () => {
    if (!cfg.outputTargetFieldId || !output) return;
    onUpdateField?.(cfg.outputTargetFieldId, output);
    setApplied(true);
    setTimeout(() => setApplied(false), 2000);
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-gradient-to-br from-indigo-500/[0.04] to-violet-500/[0.04] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Bot size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'AI Agent Runner'}
              </div>
              <div className="text-[10px] text-zinc-500">
                {cfg.agentName || (agentId ? `Agent linked` : 'Agent Studio • Select AI Agent in Inspector')}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-indigo-600 text-white flex items-center gap-1">
            <Sparkles size={10} /> {cfg.buttonLabel || 'Run Agent'}
          </span>
        </div>
        {cfg.promptTemplate && (
          <div className="px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 text-[10px] text-zinc-500 truncate font-mono">
            {cfg.promptTemplate}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 bg-gradient-to-r from-indigo-500/[0.05] via-violet-500/[0.03] to-transparent">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Bot size={15} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
              {field.label || 'AI Agent Runner'}
            </div>
            <div className="text-[10px] text-zinc-500 truncate">
              {cfg.agentName || (agentId ? 'Workforce AI Agent' : 'No agent selected')}
              {meta?.latencyMs ? ` • ${(meta.latencyMs / 1000).toFixed(1)}s` : ''}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={!agentId || running}
          onClick={runAgent}
          className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white flex items-center gap-1.5 shrink-0 shadow-xs"
        >
          {running ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
          {running ? 'Running...' : cfg.buttonLabel || 'Run Agent'}
        </button>
      </div>

      <div className="p-3.5 space-y-3">
        {cfg.allowCustomPrompt !== false && !readonly && (
          <div className="flex gap-2">
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  runAgent();
                }
              }}
              placeholder={
                cfg.promptTemplate
                  ? 'Optional instruction override (leave blank to run default prompt)...'
                  : 'Ask this agent about the current record...'
              }
              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
        )}

        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}

        {output ? (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3.5 space-y-2.5">
            <div className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
              {output}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <button
                type="button"
                onClick={handleCopy}
                className="px-2.5 py-1 rounded-md text-[10px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 flex items-center gap-1"
              >
                {copied ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              {cfg.outputTargetFieldId && !readonly && (
                <button
                  type="button"
                  onClick={handleApplyToField}
                  className="px-2.5 py-1 rounded-md text-[10px] font-semibold bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600/20 flex items-center gap-1"
                >
                  {applied ? <Check size={11} /> : <ArrowDownToLine size={11} />}
                  {applied ? 'Applied to Field' : 'Apply to Field'}
                </button>
              )}
            </div>
          </div>
        ) : (
          !running && (
            <div className="text-center py-4 text-[11px] text-zinc-400">
              Click <strong>{cfg.buttonLabel || 'Run Agent'}</strong> to execute this AI Agent with the current record context.
            </div>
          )
        )}
      </div>
    </div>
  );
};
