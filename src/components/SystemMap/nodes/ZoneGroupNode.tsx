import React from 'react';
import { Globe, Layers, Share2 } from 'lucide-react';

interface ZoneGroupData {
  title: string;
  subtitle: string;
  variant: 'external_in' | 'internal' | 'external_out';
  count: number;
  columnHeaders?: string[];
}

const VARIANT_STYLES: Record<
  ZoneGroupData['variant'],
  {
    wrapper: string;
    badge: string;
    iconBg: string;
    Icon: React.FC<{ size?: number; className?: string }>;
  }
> = {
  external_in: {
    wrapper:
      'bg-sky-50/55 dark:bg-sky-950/20 border-2 border-dashed border-sky-300/80 dark:border-sky-700/60',
    badge: 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300',
    iconBg: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
    Icon: Globe,
  },
  internal: {
    wrapper:
      'bg-indigo-50/50 dark:bg-indigo-950/20 border-2 border-indigo-300/80 dark:border-indigo-500/40 shadow-sm',
    badge: 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300',
    iconBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
    Icon: Layers,
  },
  external_out: {
    wrapper:
      'bg-emerald-50/50 dark:bg-emerald-950/20 border-2 border-dashed border-emerald-300/80 dark:border-emerald-700/60',
    badge: 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
    iconBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    Icon: Share2,
  },
};

export const ZoneGroupNode: React.FC<{ data: ZoneGroupData }> = ({ data }) => {
  const style = VARIANT_STYLES[data.variant] || VARIANT_STYLES.internal;
  const Icon = style.Icon;

  return (
    <div
      className={`w-full h-full rounded-3xl p-4 pointer-events-none select-none ${style.wrapper}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className={`p-1.5 rounded-xl ${style.iconBg}`}>
            <Icon size={15} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                {data.title}
              </h3>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${style.badge}`}>
                {data.count}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight mt-0.5">
              {data.subtitle}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
