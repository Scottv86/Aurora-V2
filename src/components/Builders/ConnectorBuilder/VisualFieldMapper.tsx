import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Wand2, Save, Unlink, CheckCircle2, Sparkles, Box } from 'lucide-react';
import { clsx } from 'clsx';
import { flattenFields } from '../../../lib/utils';
import { AuroraSpinner } from '../../UI/Primitives';

export interface VisualFieldMapperProps {
  outputs: Array<{ name: string; label?: string; type?: string }>;
  modules: any[];
  selectedModuleId: string;
  onSelectModuleId: (id: string) => void;
  mappings: Record<string, string>;
  onChangeMappings: (next: Record<string, string>) => void;
  onSaveMapping: () => Promise<void>;
  savingMapping: boolean;
  sampleData?: Record<string, any> | null;
  isSelected?: boolean;
  onSelectStage?: () => void;
}

interface WireSegment {
  outputName: string;
  targetFieldId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const VisualFieldMapper: React.FC<VisualFieldMapperProps> = ({
  outputs,
  modules,
  selectedModuleId,
  onSelectModuleId,
  mappings,
  onChangeMappings,
  onSaveMapping,
  savingMapping,
  sampleData,
  isSelected,
  onSelectStage,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const outputPortRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const targetPortRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [activeOutputName, setActiveOutputName] = useState<string | null>(null);
  const [hoveredWire, setHoveredWire] = useState<string | null>(null);
  const [wires, setWires] = useState<WireSegment[]>([]);

  const selectedModule = useMemo(
    () => modules.find((m) => m.id === selectedModuleId),
    [modules, selectedModuleId]
  );

  const targetFields = useMemo(() => {
    if (!selectedModule) return [];
    const layout =
      selectedModule.layout ||
      selectedModule.config?.layout ||
      selectedModule.config?.fields ||
      [];
    return flattenFields(layout).filter(
      (f: any) => !['heading', 'divider', 'spacer', 'alert', 'connector'].includes(f.type)
    );
  }, [selectedModule]);

  const computeWires = () => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const next: WireSegment[] = [];

    for (const [outputName, targetFieldId] of Object.entries(mappings || {})) {
      if (!targetFieldId) continue;
      const srcEl = outputPortRefs.current[outputName];
      const dstEl = targetPortRefs.current[targetFieldId];
      if (!srcEl || !dstEl) continue;

      const s = srcEl.getBoundingClientRect();
      const d = dstEl.getBoundingClientRect();
      next.push({
        outputName,
        targetFieldId,
        x1: s.left + s.width / 2 - rect.left,
        y1: s.top + s.height / 2 - rect.top,
        x2: d.left + d.width / 2 - rect.left,
        y2: d.top + d.height / 2 - rect.top,
      });
    }
    setWires(next);
  };

  useLayoutEffect(() => {
    computeWires();
  }, [mappings, outputs, targetFields, selectedModuleId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => computeWires());
    ro.observe(container);
    window.addEventListener('resize', computeWires);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', computeWires);
    };
  }, [mappings, outputs, targetFields]);

  const handleAutoMap = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = { ...mappings };
    outputs.forEach((out) => {
      if (next[out.name]) return;
      const match = targetFields.find(
        (f: any) =>
          f.name?.toLowerCase() === out.name.toLowerCase() ||
          f.label?.toLowerCase() === (out.label || out.name).toLowerCase()
      );
      if (match) next[out.name] = match.id;
    });
    onChangeMappings(next);
  };

  const handleOutputClick = (outputName: string) => {
    setActiveOutputName((prev) => (prev === outputName ? null : outputName));
  };

  const handleTargetClick = (fieldId: string) => {
    if (!activeOutputName) return;
    onChangeMappings({ ...mappings, [activeOutputName]: fieldId });
    setActiveOutputName(null);
  };

  const handleDisconnect = (outputName: string) => {
    const next = { ...mappings };
    delete next[outputName];
    onChangeMappings(next);
  };

  const mappedCount = Object.values(mappings || {}).filter(Boolean).length;

  return (
    <div
      onClick={onSelectStage}
      className={clsx(
        'bg-white dark:bg-zinc-900 rounded-2xl border transition-all shadow-xs overflow-hidden',
        isSelected
          ? 'border-indigo-500 ring-2 ring-indigo-500/15'
          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
      )}
    >
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Box size={14} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                4. Visual Field Mapping
              </span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                {mappedCount} mapped
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Click an API output dot, then click a Module field to wire them together.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <select
            value={selectedModuleId}
            onChange={(e) => onSelectModuleId(e.target.value)}
            className="h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
          >
            {modules.length === 0 && <option value="">No modules available</option>}
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleAutoMap}
            disabled={outputs.length === 0 || targetFields.length === 0}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-40"
          >
            <Wand2 size={12} className="text-indigo-500" />
            <span>Auto-Map</span>
          </button>

          {selectedModule && outputs.length > 0 && (
            <button
              type="button"
              onClick={onSaveMapping}
              disabled={savingMapping}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {savingMapping ? <AuroraSpinner className="w-3.5 h-3.5" /> : <Save size={12} />}
              <span>Save Mapping</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Wire Canvas */}
      {outputs.length === 0 ? (
        <div className="p-8 text-center space-y-1.5">
          <Sparkles size={18} className="mx-auto text-zinc-300 dark:text-zinc-700" />
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
            No output fields defined yet
          </p>
          <p className="text-[11px] text-zinc-400">
            Run a live test above and click "Infer Output Schema", or add outputs in the right Inspector.
          </p>
        </div>
      ) : (
        <div
          ref={containerRef}
          onClick={(e) => e.stopPropagation()}
          className="relative p-5 grid grid-cols-1 md:grid-cols-[1fr_88px_1fr] gap-3 items-start"
        >
          {/* SVG Bezier Wires Overlay (desktop 2-column layout) */}
          <svg
            className="hidden md:block pointer-events-none absolute inset-0 w-full h-full overflow-visible z-10"
          >
            {wires.map((w) => {
              const dx = Math.max(40, Math.abs(w.x2 - w.x1) * 0.5);
              const d = `M ${w.x1} ${w.y1} C ${w.x1 + dx} ${w.y1}, ${w.x2 - dx} ${w.y2}, ${w.x2} ${w.y2}`;
              const isHov = hoveredWire === w.outputName || activeOutputName === w.outputName;
              return (
                <g key={`${w.outputName}-${w.targetFieldId}`} className="pointer-events-auto">
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredWire(w.outputName)}
                    onMouseLeave={() => setHoveredWire(null)}
                    onClick={() => handleDisconnect(w.outputName)}
                  >
                    <title>Click wire to disconnect</title>
                  </path>
                  <path
                    d={d}
                    fill="none"
                    stroke={isHov ? '#4f46e5' : '#818cf8'}
                    strokeWidth={isHov ? 2.5 : 1.75}
                    strokeDasharray={isHov ? undefined : undefined}
                    className="transition-all pointer-events-none"
                  />
                </g>
              );
            })}
          </svg>

          {/* Left Column: API Outputs */}
          <div className="space-y-2 relative z-20">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-1">
              API Response Outputs ({outputs.length})
            </div>
            {outputs.map((out) => {
              const isMapped = Boolean(mappings[out.name]);
              const isPicking = activeOutputName === out.name;
              const liveSample =
                sampleData && typeof sampleData === 'object' ? sampleData[out.name] : undefined;

              return (
                <div
                  key={out.name}
                  onMouseEnter={() => setHoveredWire(out.name)}
                  onMouseLeave={() => setHoveredWire(null)}
                  className={clsx(
                    'flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-all',
                    isPicking
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 ring-2 ring-indigo-500/20'
                      : isMapped
                        ? 'border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-zinc-950'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/60'
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {out.label || out.name}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400">
                        {out.type || 'string'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[11px] font-mono text-zinc-400 truncate">
                        {out.name}
                      </span>
                      {liveSample !== undefined && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] truncate max-w-[140px]">
                          {typeof liveSample === 'object' ? JSON.stringify(liveSample) : String(liveSample)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isMapped && (
                      <button
                        type="button"
                        onClick={() => handleDisconnect(out.name)}
                        title="Unmap field"
                        className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Unlink size={12} />
                      </button>
                    )}
                    <button
                      ref={(el) => {
                        outputPortRefs.current[out.name] = el;
                      }}
                      type="button"
                      onClick={() => handleOutputClick(out.name)}
                      title={isPicking ? 'Cancel wiring' : 'Click to wire to a Module field'}
                      className={clsx(
                        'w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all cursor-pointer',
                        isPicking
                          ? 'bg-indigo-600 border-indigo-600 scale-110'
                          : isMapped
                            ? 'bg-indigo-500 border-indigo-500'
                            : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-600 hover:border-indigo-500'
                      )}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Center Spacer for SVG Wires */}
          <div className="hidden md:flex flex-col items-center justify-center self-stretch text-[10px] text-zinc-400 select-none">
            {activeOutputName && (
              <span className="px-2 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 font-medium text-center leading-tight">
                Pick target field →
              </span>
            )}
          </div>

          {/* Right Column: Target Module Fields */}
          <div className="space-y-2 relative z-20">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-1">
              {selectedModule ? `${selectedModule.name} Fields (${targetFields.length})` : 'Target Module Fields'}
            </div>
            {targetFields.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-xs text-zinc-400 text-center">
                {selectedModule ? 'This module has no mappable fields yet.' : 'Select a Module above.'}
              </div>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1 custom-scrollbar" onScroll={computeWires}>
                {targetFields.map((f: any) => {
                  const mappedFrom = Object.entries(mappings).find(([, v]) => v === f.id)?.[0];
                  const isTargetHighlight = Boolean(activeOutputName);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleTargetClick(f.id)}
                      className={clsx(
                        'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left text-xs transition-all',
                        activeOutputName ? 'cursor-pointer' : 'cursor-default',
                        mappedFrom
                          ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : isTargetHighlight
                            ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/30 dark:bg-indigo-950/20 hover:border-indigo-500'
                            : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950'
                      )}
                    >
                      <span
                        ref={(el) => {
                          targetPortRefs.current[f.id] = el as any;
                        }}
                        className={clsx(
                          'w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center transition-all',
                          mappedFrom
                            ? 'bg-emerald-500 border-emerald-500'
                            : isTargetHighlight
                              ? 'bg-white dark:bg-zinc-900 border-indigo-400'
                              : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-600'
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {f.label || f.name}
                          </span>
                          {mappedFrom && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
                              <CheckCircle2 size={11} />
                              {mappedFrom}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-zinc-400 truncate block">
                          {f.name} · {f.type}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
