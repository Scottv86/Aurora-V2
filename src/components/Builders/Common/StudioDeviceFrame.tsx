import React from 'react';
import { Tablet, Smartphone } from 'lucide-react';
import { cn } from '../../../lib/utils';

export type StudioViewportMode = 'desktop' | 'tablet' | 'mobile';

export interface StudioDeviceFrameProps {
  /** Active device viewport mode */
  viewport: StudioViewportMode;
  /** Whether this frame represents an editable design canvas or an interactive preview */
  mode?: 'canvas' | 'preview';
  /** Optional custom title in the tablet bezel header (defaults to Tablet Canvas/Preview (768px)) */
  tabletTitle?: string;
  /** Optional custom subtitle in the tablet bezel header */
  tabletSubtitle?: string;
  /** Optional custom title in the mobile bezel header (defaults to Mobile Canvas/Preview (390px)) */
  mobileTitle?: string;
  /** Optional custom subtitle in the mobile bezel header */
  mobileSubtitle?: string;
  /** Classes applied only in desktop mode (e.g. 'max-w-3xl', 'max-w-[1440px]', 'w-full') */
  desktopClassName?: string;
  /** Additional classes applied to the outer shell in tablet mode */
  tabletClassName?: string;
  /** Additional classes applied to the outer shell in mobile mode */
  mobileClassName?: string;
  /** Additional classes applied in all viewport modes (e.g. 'space-y-4') */
  className?: string;
  /** Optional inline styles (e.g. canvas zoom / transform) */
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * Unified outer device bezel shell used across all Aurora Studios
 * (Form Studio, Module Studio, Queue Studio, Search Studio, Page Studio,
 * Site Studio, Brand Studio, Document Studio, and Preview Modals).
 *
 * Matches Form Studio's signature tablet (768px) and mobile (390px) device
 * shells with the bezel header bar and speaker notch indicator.
 */
export const StudioDeviceFrame: React.FC<StudioDeviceFrameProps> = ({
  viewport,
  mode = 'canvas',
  tabletTitle,
  tabletSubtitle,
  mobileTitle,
  mobileSubtitle,
  desktopClassName = 'max-w-3xl',
  tabletClassName,
  mobileClassName,
  className,
  style,
  children,
}) => {
  const resolvedTabletTitle =
    tabletTitle ?? (mode === 'preview' ? 'Tablet Preview (768px)' : 'Tablet Canvas (768px)');
  const resolvedTabletSubtitle =
    tabletSubtitle ?? (mode === 'preview' ? 'Interactive live testing' : 'Adaptive touch & column layout');
  const resolvedMobileTitle =
    mobileTitle ?? (mode === 'preview' ? 'Mobile Preview (390px)' : 'Mobile Canvas (390px)');
  const resolvedMobileSubtitle =
    mobileSubtitle ?? (mode === 'preview' ? 'Interactive live testing' : 'Single-column stack');

  return (
    <div
      style={style}
      className={cn(
        'w-full mx-auto transition-all duration-300',
        viewport === 'desktop' && desktopClassName,
        viewport === 'tablet' &&
          'w-[768px] max-w-full p-6 bg-zinc-200/50 dark:bg-zinc-900/60 rounded-[2.5rem] border-2 border-zinc-300/80 dark:border-zinc-700/80 shadow-2xl ring-1 ring-black/5',
        viewport === 'tablet' && tabletClassName,
        viewport === 'mobile' &&
          'w-[390px] max-w-full p-4 bg-zinc-200/80 dark:bg-zinc-900/80 rounded-[3rem] border-[6px] border-zinc-300 dark:border-zinc-700 shadow-2xl ring-1 ring-black/10',
        viewport === 'mobile' && mobileClassName,
        className
      )}
    >
      {viewport === 'tablet' && (
        <div className="flex items-center justify-between px-3.5 py-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-xl text-[10px] font-mono text-zinc-500 border border-zinc-200 dark:border-zinc-700/80 shrink-0">
          <div className="flex items-center gap-1.5">
            <Tablet size={12} className="text-indigo-500" />
            <span className="font-bold text-zinc-700 dark:text-zinc-300">
              {resolvedTabletTitle}
            </span>
          </div>
          <span className="text-[9px] text-zinc-400">{resolvedTabletSubtitle}</span>
        </div>
      )}

      {viewport === 'mobile' && (
        <div className="flex flex-col items-center gap-1 pb-1 shrink-0">
          <div className="w-16 h-1 rounded-full bg-zinc-400 dark:bg-zinc-600 mb-0.5" />
          <div className="w-full flex items-center justify-between px-3 py-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg text-[10px] font-mono text-zinc-500 border border-zinc-200 dark:border-zinc-700/80">
            <div className="flex items-center gap-1.5">
              <Smartphone size={11} className="text-indigo-500" />
              <span className="font-bold text-zinc-700 dark:text-zinc-300">
                {resolvedMobileTitle}
              </span>
            </div>
            <span className="text-[9px] text-zinc-400">{resolvedMobileSubtitle}</span>
          </div>
        </div>
      )}

      {children}
    </div>
  );
};
