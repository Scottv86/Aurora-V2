import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';
import { ModuleField } from '../../types/platform';

interface AccordionSectionProps {
  section: ModuleField;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  isLast: boolean;
}

const AccordionSection: React.FC<AccordionSectionProps> = ({
  section,
  isOpen,
  onToggle,
  children,
  isLast
}) => {
  const [isAnimating, setIsAnimating] = useState(false);

  return (
    <div
      className={cn(
        "transition-all duration-300 relative focus-within:z-30 hover:z-20",
        (isOpen && !isAnimating) ? "overflow-visible" : "overflow-hidden",
        !isLast && "border-b border-zinc-200/60 dark:border-zinc-800/60",
        isLast && "rounded-b-xl"
      )}
    >
      {/* Section Header - Slim & Clean */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle();
          }
        }}
        className={cn(
          "px-3.5 py-2.5 flex items-center justify-between cursor-pointer select-none group/header transition-colors",
          isOpen
            ? "bg-zinc-50/70 dark:bg-zinc-800/25"
            : "hover:bg-zinc-100/50 dark:hover:bg-zinc-800/40",
          isLast && !isOpen && "rounded-b-xl"
        )}
      >
        <div className="flex flex-col min-w-0 pr-3">
          <h6
            className={cn(
              "text-xs transition-colors truncate",
              isOpen
                ? "font-semibold text-zinc-900 dark:text-zinc-100"
                : "font-medium text-zinc-600 dark:text-zinc-400 group-hover/header:text-zinc-900 dark:group-hover/header:text-zinc-200"
            )}
          >
            {section.label}
          </h6>
          {section.helperText && (
            <p className="text-[10px] text-zinc-400 font-medium tracking-normal mt-0.5 truncate">
              {section.helperText}
            </p>
          )}
        </div>

        <div className="p-0.5 text-zinc-400 group-hover/header:text-zinc-700 dark:group-hover/header:text-zinc-200 transition-colors shrink-0">
          <ChevronDown
            size={14}
            className={cn(
              "transition-transform duration-200 ease-out",
              isOpen ? "rotate-0" : "-rotate-90"
            )}
          />
        </div>
      </div>

      {/* Content */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            onAnimationStart={() => setIsAnimating(true)}
            onAnimationComplete={() => setIsAnimating(false)}
            transition={{
              height: { duration: 0.25, ease: [0.04, 0.62, 0.23, 0.98] },
              opacity: { duration: 0.15 }
            }}
            className={cn(isAnimating ? "overflow-hidden" : "overflow-visible")}
          >
            <div className="h-px bg-zinc-200/60 dark:bg-zinc-800/60" />
            <div className="p-3.5">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface AccordionContainerProps {
  field: ModuleField;
  renderContent: (section: ModuleField) => React.ReactNode;
  defaultOpenId?: string;
  className?: string;
}

export const AccordionContainer: React.FC<AccordionContainerProps> = ({
  field,
  renderContent,
  defaultOpenId,
  className
}) => {
  const sections = field.fields || [];
  const [openId, setOpenId] = useState<string | null>(defaultOpenId || sections[0]?.id || null);

  const handleToggle = (id: string) => {
    setOpenId(prev => (prev === id ? null : id));
  };

  return (
    <div
      className={cn(
        "w-full transition-all duration-300 rounded-xl bg-white dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800/80 shadow-sm overflow-visible relative focus-within:z-30 hover:z-20",
        className
      )}
    >
      {/* Main Accordion Header - Slim & Dense (matches CollapsibleFieldGroup) */}
      <div className="px-3.5 py-2 flex items-center justify-between select-none rounded-t-xl">
        <div className="flex flex-col min-w-0">
          <h5 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 truncate">
            {field.label}
          </h5>
          {field.helperText && (
            <p className="text-[10px] text-zinc-400 font-medium tracking-normal mt-0.5 truncate">
              {field.helperText}
            </p>
          )}
        </div>
      </div>

      <div className="h-px bg-zinc-200/60 dark:bg-zinc-800/60" />

      {/* Sections */}
      <div className="flex flex-col">
        {sections.map((section, idx) => (
          <AccordionSection
            key={section.id}
            section={section}
            isOpen={openId === section.id}
            onToggle={() => handleToggle(section.id)}
            isLast={idx === sections.length - 1}
          >
            {renderContent(section)}
          </AccordionSection>
        ))}

        {sections.length === 0 && (
          <div className="px-3.5 py-6 text-center">
            <p className="text-xs text-zinc-400">No sections defined</p>
          </div>
        )}
      </div>
    </div>
  );
};
