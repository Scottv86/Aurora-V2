import React, { useEffect, useMemo, useState } from 'react';
import {
  GitBranch,
  CheckCircle2,
  Circle,
  Loader2,
  ChevronRight,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { PlatformBlockRuntimeProps, WorkflowStageBlockConfig } from './types';

interface StageNode {
  id: string;
  name: string;
  type: string;
  stageOrder?: number;
  substeps?: Array<{ id: string; label: string; required?: boolean }>;
}

export const WorkflowStageBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  moduleId,
  recordData,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: WorkflowStageBlockConfig = (field.workflowStageConfig as WorkflowStageBlockConfig) || {};

  const [stages, setStages] = useState<StageNode[]>([]);
  const [workflowName, setWorkflowName] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const currentStatus = String(recordData?.status || '').trim();

  useEffect(() => {
    if (editMode) return;
    let active = true;
    setLoading(true);
    const url = cfg.workflowId
      ? `/api/workflows/${cfg.workflowId}`
      : moduleId
      ? `/api/workflows?moduleId=${encodeURIComponent(moduleId)}`
      : '/api/workflows';

    platformApiFetch<any>(tenantId, url)
      .then((res) => {
        if (!active) return;
        const wf = Array.isArray(res) ? res[0] : res?.workflows?.[0] || res;
        if (!wf) return;
        setWorkflowName(wf.name || '');
        const nodes: any[] = Array.isArray(wf.nodes)
          ? wf.nodes
          : Array.isArray(wf.definition?.nodes)
          ? wf.definition.nodes
          : [];
        const stageNodes: StageNode[] = nodes
          .filter((n) => n.isStage || ['START', 'STATUS', 'APPROVAL', 'END'].includes(String(n.type || '').toUpperCase()))
          .sort((a, b) => (a.stageOrder ?? 999) - (b.stageOrder ?? 999))
          .map((n) => ({
            id: n.id,
            name: n.name || n.label || n.data?.label || 'Stage',
            type: n.type || 'STATUS',
            stageOrder: n.stageOrder,
            substeps: Array.isArray(n.substeps) ? n.substeps : [],
          }));
        setStages(stageNodes);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tenantId, cfg.workflowId, moduleId, editMode]);

  const activeIdx = useMemo(() => {
    if (!currentStatus || stages.length === 0) return 0;
    const idx = stages.findIndex(
      (s) => s.name.toLowerCase() === currentStatus.toLowerCase() || s.id === currentStatus
    );
    return idx >= 0 ? idx : 0;
  }, [stages, currentStatus]);

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <GitBranch size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'Workflow Stage & Checklist'}
              </div>
              <div className="text-[10px] text-zinc-500">
                Workflow Studio • Live Stage Stepper & Substep Checklists
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            Workflow
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {['Intake', 'Review', 'Approval', 'Complete'].map((s, i) => (
            <React.Fragment key={s}>
              <span
                className={cn(
                  'px-2.5 py-1 rounded-full text-[10px] font-semibold',
                  i === 0
                    ? 'bg-emerald-500/15 text-emerald-700'
                    : i === 1
                    ? 'bg-indigo-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                )}
              >
                {s}
              </span>
              {i < 3 && <ChevronRight size={11} className="text-zinc-400" />}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  const activeStage = stages[activeIdx];

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <GitBranch size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || workflowName || 'Workflow Stage'}
            </div>
            <div className="text-[10px] text-zinc-500">
              Current stage: <strong className="text-indigo-600 dark:text-indigo-400">{currentStatus || activeStage?.name || 'Not started'}</strong>
            </div>
          </div>
        </div>
        {loading && <Loader2 size={13} className="animate-spin text-indigo-500" />}
      </div>

      <div className="p-4 space-y-3">
        {stages.length === 0 ? (
          <div className="text-center py-3 text-xs text-zinc-400">
            No workflow stages linked to this module yet.
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {stages.map((stage, idx) => {
                const isDone = idx < activeIdx;
                const isCurrent = idx === activeIdx;
                return (
                  <React.Fragment key={stage.id}>
                    <div
                      className={cn(
                        'px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 border',
                        isDone
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                          : isCurrent
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-800'
                      )}
                    >
                      {isDone ? <CheckCircle2 size={12} /> : <Circle size={10} />}
                      {stage.name}
                    </div>
                    {idx < stages.length - 1 && <ChevronRight size={13} className="text-zinc-300 dark:text-zinc-700 shrink-0" />}
                  </React.Fragment>
                );
              })}
            </div>

            {cfg.showSubsteps !== false && activeStage?.substeps && activeStage.substeps.length > 0 && (
              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Stage Checklist ({activeStage.name})
                </div>
                {activeStage.substeps.map((sub) => (
                  <div
                    key={sub.id}
                    className="px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between text-xs"
                  >
                    <span className="text-zinc-700 dark:text-zinc-300">{sub.label}</span>
                    {sub.required && (
                      <span className="text-[9px] font-bold uppercase text-amber-600 bg-amber-500/10 px-1.5 py-0.5 rounded">
                        Required
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
