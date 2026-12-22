import React from 'react';
import {
  FileText,
  GitBranch,
  ShieldCheck,
  Zap,
  Plug,
  Layers,
  Network,
  ArrowUpRight,
  Plus,
} from 'lucide-react';

interface ModuleConnectedHubProps {
  moduleName: string;
  moduleId?: string;
  forms: any[];
  workflow: any;
  validationRules: any[];
  automations: any[];
  boundConnectorsCount: number;
  linkedFields: any[];
  modules: any[];
  onOpenFormStudio: (formId?: string) => void;
  onOpenWorkflowStudio: () => void;
  onOpenRulesStudio: (ruleId?: string) => void;
  onOpenAutomationStudio: (automationId?: string) => void;
  onOpenConnectors: () => void;
  onOpenWhereUsed: () => void;
  onOpenRelationshipMap: () => void;
}

const formatFormUsage = (usage?: string) => {
  switch (usage) {
    case 'workspace_create':
      return 'New Record Form';
    case 'workspace_edit':
      return 'Edit Record Form';
    case 'public_portal':
    case 'public_link':
      return 'Public Form';
    case 'intake':
      return 'Intake Form';
    default:
      return usage || 'New Record Form';
  }
};

export const ModuleConnectedHub: React.FC<ModuleConnectedHubProps> = ({
  moduleName,
  moduleId,
  forms,
  workflow,
  validationRules,
  automations,
  boundConnectorsCount,
  linkedFields,
  modules,
  onOpenFormStudio,
  onOpenWorkflowStudio,
  onOpenRulesStudio,
  onOpenAutomationStudio,
  onOpenConnectors,
  onOpenWhereUsed,
  onOpenRelationshipMap,
}) => {
  const workflowStages = Array.isArray(workflow?.nodes) ? workflow.nodes.length : 0;
  const workflowTransitions = Array.isArray(workflow?.edges) ? workflow.edges.length : 0;

  return (
    <div className="h-full overflow-y-auto p-6 lg:p-8 bg-zinc-50 dark:bg-zinc-950 custom-scrollbar">
      <div className="max-w-5xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-white tracking-tight">
              Connected Assets
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Forms, workflows, rules, automations, and connectors scoped to {moduleName || 'this module'}. Click any item to edit in its Studio.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenRelationshipMap}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Network size={13} className="text-indigo-500" />
              <span>Relationship Map</span>
            </button>
            {moduleId && moduleId !== 'new' && (
              <button
                type="button"
                onClick={onOpenWhereUsed}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <Layers size={13} className="text-indigo-500" />
                <span>Where Used</span>
              </button>
            )}
          </div>
        </div>

        {/* Connected Studio Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Forms */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <FileText size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>Forms</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                        {forms.length}
                      </span>
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Intake, create, edit, and public portal forms
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenFormStudio()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Plus size={12} />
                  <span>Form Studio</span>
                </button>
              </div>

              {forms.length === 0 ? (
                <p className="text-xs text-zinc-400 py-3">No custom forms linked yet.</p>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-100 dark:border-zinc-800 rounded-xl overflow-hidden">
                  {forms.slice(0, 5).map((f: any) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onOpenFormStudio(f.id)}
                      className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {f.name || f.title || 'Untitled Form'}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {(f.fields || []).length} fields · {formatFormUsage(f.usage)}
                        </div>
                      </div>
                      <ArrowUpRight size={14} className="text-zinc-400 shrink-0 ml-2" />
                    </button>
                  ))}
                  {forms.length > 5 && (
                    <button
                      type="button"
                      onClick={() => onOpenFormStudio()}
                      className="w-full px-3 py-2 text-center text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer"
                    >
                      View all {forms.length} forms in Form Studio
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Workflow */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <GitBranch size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Lifecycle Workflow
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Stages, approvals, and status transitions
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenWorkflowStudio}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-medium transition-colors cursor-pointer"
                >
                  <span>Workflow Studio</span>
                  <ArrowUpRight size={12} />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    {workflow?.name || `${moduleName || 'Module'} Workflow`}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {workflowStages > 0
                      ? `${workflowStages} ${workflowStages === 1 ? 'stage' : 'stages'} · ${workflowTransitions} ${workflowTransitions === 1 ? 'transition' : 'transitions'}`
                      : 'No workflow stages configured yet'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenWorkflowStudio}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Edit
                </button>
              </div>
            </div>
          </section>

          {/* Rules */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <ShieldCheck size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>Rules</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                        {validationRules.length}
                      </span>
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Validation rules, guards, and compliance checks
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenRulesStudio()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Plus size={12} />
                  <span>Rules Studio</span>
                </button>
              </div>

              {validationRules.length === 0 ? (
                <p className="text-xs text-zinc-400 py-3">No rules configured for this module yet.</p>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-100 dark:border-zinc-800 rounded-xl overflow-hidden">
                  {validationRules.slice(0, 5).map((r: any) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onOpenRulesStudio(r.id)}
                      className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {r.name || 'Untitled Rule'}
                      </span>
                      <ArrowUpRight size={14} className="text-zinc-400 shrink-0 ml-2" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Automations */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                    <Zap size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>Automations</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                        {automations.length}
                      </span>
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Event triggers, notifications, and SLA actions
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAutomationStudio()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Plus size={12} />
                  <span>Automation Studio</span>
                </button>
              </div>

              {automations.length === 0 ? (
                <p className="text-xs text-zinc-400 py-3">No automations configured for this module yet.</p>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-100 dark:border-zinc-800 rounded-xl overflow-hidden">
                  {automations.slice(0, 5).map((a: any, idx: number) => (
                    <button
                      key={a.id || idx}
                      type="button"
                      onClick={() => onOpenAutomationStudio(a.id)}
                      className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {a.name || `Automation ${idx + 1}`}
                      </span>
                      <ArrowUpRight size={14} className="text-zinc-400 shrink-0 ml-2" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Connectors & Linked Modules Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Plug size={16} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Connectors ({boundConnectorsCount})
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  External API data bindings and auto-population mappings
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenConnectors}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            >
              <span>Manage</span>
              <ArrowUpRight size={12} />
            </button>
          </section>

          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Network size={16} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Linked Modules ({linkedFields.length})
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {linkedFields.length > 0
                    ? linkedFields
                        .map((f: any) => {
                          const targetId = f.targetModuleId || f.linkedModuleId || f.relationModuleId;
                          return modules.find((m: any) => m.id === targetId)?.name || targetId;
                        })
                        .filter(Boolean)
                        .slice(0, 3)
                        .join(', ')
                    : 'No lookup or relationship fields yet'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenRelationshipMap}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            >
              <span>View Map</span>
              <ArrowUpRight size={12} />
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
