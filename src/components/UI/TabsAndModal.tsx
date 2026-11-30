import React from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from './Primitives';
import { AuroraModal } from './AuroraModal';

interface Tab {
  id: string;
  label: string;
  icon?: React.ElementType;
}

interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
  firstTabPadding?: boolean;
}

export const Tabs = ({ tabs, activeTab, onChange, className, firstTabPadding = true }: TabsProps) => {
  return (
    <div className={cn('flex items-center border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto no-scrollbar', className)}>
      <div className="flex items-center gap-1 min-w-full">
        {tabs.map((tab, idx) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onChange(tab.id)}
              className={cn(
                'relative flex items-center gap-2 py-4 text-sm font-bold transition-all outline-none whitespace-nowrap',
                idx === 0 && !firstTabPadding ? 'pl-0 pr-4' : 'px-4',
                isActive 
                  ? 'text-zinc-900 dark:text-zinc-100' 
                  : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200'
              )}
            >
              {tab.icon && <tab.icon size={16} className={cn(isActive ? 'text-blue-600' : 'text-zinc-400')} />}
              <span className="tracking-tight">{tab.label}</span>
              {isActive && (
                <motion.div
                  layoutId="activeTab"
                  className={cn(
                    "absolute bottom-0 h-0.5 bg-blue-600",
                    idx === 0 && !firstTabPadding ? "left-0 right-4" : "left-0 right-0"
                  )}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};


interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Modal = ({ isOpen, onClose, title, children, footer, size = 'md' }: ModalProps) => {
  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className={cn(
        'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col max-h-[88vh]',
        sizes[size]
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-6 py-4 shrink-0">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">{children}</div>

      {/* Footer */}
      {footer && (
        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 px-6 py-3.5 shrink-0">
          {footer}
        </div>
      )}
    </AuroraModal>
  );
};
