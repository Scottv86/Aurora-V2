import React from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  Globe,
  FileText,
  Mail,
  Key,
  Layers,
  ListTodo,
  ShieldCheck,
  Layout,
  ListOrdered,
  BarChart2,
  Target,
  FileCode2,
  Zap,
  GitBranch,
  Bot,
  Clock,
  Plug,
  Webhook,
  CreditCard,
  Sparkles,
  Link2,
  ChevronDown,
  Pin,
} from 'lucide-react';
import { SystemMapCategory, SystemMapEntityNode, SystemMapNodeStatus } from '../types';

interface SystemEntityNodeProps {
  data: {
    entity: SystemMapEntityNode;
    connectionCount: number;
    isSelected: boolean;
    isDimmed: boolean;
  };
}

const CATEGORY_META: Record<
  SystemMapCategory,
  {
    accent: string;
    iconBg: string;
    Icon: React.FC<{ size?: number; className?: string }>;
  }
> = {
  site: { accent: 'bg-sky-500', iconBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400', Icon: Globe },
  form: { accent: 'bg-cyan-500', iconBg: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400', Icon: FileText },
  mailbox: { accent: 'bg-blue-500', iconBg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400', Icon: Mail },
  api_inbound: { accent: 'bg-slate-500', iconBg: 'bg-slate-500/10 text-slate-600 dark:text-slate-400', Icon: Key },
  module: { accent: 'bg-indigo-500', iconBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400', Icon: Layers },
  global_list: { accent: 'bg-indigo-400', iconBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400', Icon: ListTodo },
  validation_rule: { accent: 'bg-rose-500', iconBg: 'bg-rose-500/10 text-rose-600 dark:text-rose-400', Icon: ShieldCheck },
  page: { accent: 'bg-slate-500', iconBg: 'bg-slate-500/10 text-slate-600 dark:text-slate-400', Icon: Layout },
  queue: { accent: 'bg-teal-500', iconBg: 'bg-teal-500/10 text-teal-600 dark:text-teal-400', Icon: ListOrdered },
  report: { accent: 'bg-blue-600', iconBg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400', Icon: BarChart2 },
  kpi: { accent: 'bg-emerald-600', iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', Icon: Target },
  document_template: { accent: 'bg-fuchsia-500', iconBg: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400', Icon: FileCode2 },
  automation: { accent: 'bg-amber-500', iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', Icon: Zap },
  workflow: { accent: 'bg-orange-500', iconBg: 'bg-orange-500/10 text-orange-600 dark:text-orange-400', Icon: GitBranch },
  agent: { accent: 'bg-violet-500', iconBg: 'bg-violet-500/10 text-violet-600 dark:text-violet-400', Icon: Bot },
  scheduled_job: { accent: 'bg-yellow-500', iconBg: 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400', Icon: Clock },
  connector: { accent: 'bg-emerald-500', iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', Icon: Plug },
  webhook: { accent: 'bg-pink-500', iconBg: 'bg-pink-500/10 text-pink-600 dark:text-pink-400', Icon: Webhook },
  payment: { accent: 'bg-green-600', iconBg: 'bg-green-500/10 text-green-600 dark:text-green-400', Icon: CreditCard },
  ai_provider: { accent: 'bg-purple-500', iconBg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400', Icon: Sparkles },
  external_manual: { accent: 'bg-amber-600', iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', Icon: Pin },
};

const STATUS_DOT: Record<SystemMapNodeStatus, string> = {
  active: 'bg-emerald-500',
  inactive: 'bg-zinc-400',
  warning: 'bg-amber-500',
  error: 'bg-rose-500',
};

export const SystemEntityNode: React.FC<SystemEntityNodeProps> = ({ data }) => {
  const { entity, connectionCount, isSelected, isDimmed } = data;
  const meta = CATEGORY_META[entity.category] || CATEGORY_META.module;
  const Icon = meta.Icon;

  return (
    <div
      className={`group relative rounded-2xl bg-white dark:bg-zinc-900 border transition-all duration-200 overflow-hidden cursor-pointer select-none ${
        entity.isStack || entity.meta?.isManual ? 'border-dashed border-2 shadow-md' : 'border'
      } ${
        isSelected
          ? 'border-indigo-500 ring-2 ring-indigo-500/30 shadow-lg'
          : entity.status === 'error'
            ? 'border-rose-400 dark:border-rose-500/70 shadow-sm hover:shadow-md'
            : entity.status === 'warning'
              ? 'border-amber-400 dark:border-amber-500/70 shadow-sm hover:shadow-md'
              : 'border-zinc-200/90 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/70 shadow-sm hover:shadow-md'
      } ${isDimmed ? 'opacity-25 scale-[0.98]' : 'opacity-100'}`}
      title={entity.healthNote || undefined}
    >
      {/* Left accent stripe */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${meta.accent}`} />

      <Handle
        type="target"
        position={Position.Left}
        className="!w-2 !h-2 !bg-zinc-400 dark:!bg-zinc-600 !border-2 !border-white dark:!border-zinc-900 !rounded-full"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2 !h-2 !bg-zinc-400 dark:!bg-zinc-600 !border-2 !border-white dark:!border-zinc-900 !rounded-full"
      />

      <div className="pl-3.5 pr-3 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`p-1.5 rounded-lg shrink-0 ${meta.iconBg}`}>
              <Icon size={14} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT[entity.status]}`}
                  title={`Status: ${entity.status}`}
                />
                <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  {entity.label}
                </h4>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                {entity.subtitle}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 truncate">
            {entity.badge || entity.category}
          </span>
          {entity.isStack ? (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
              Expand <ChevronDown size={11} />
            </span>
          ) : connectionCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-400 dark:text-zinc-500 shrink-0">
              <Link2 size={10} />
              {connectionCount}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
};
