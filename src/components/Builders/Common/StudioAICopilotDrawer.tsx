import React, { useMemo, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CompactAIAssistantView } from '../../WorkspaceApps/CompactAIAssistantView';
import { useRegisterActiveEntity } from '../../../context/ActiveEntityContext';

export interface StudioAIContextPayload {
  domain: string;
  id: string;
  title: string;
  status?: string;
  activeTab?: string;
  keyAttributes?: Record<string, any>;
  [key: string]: any;
}

export interface StudioAICopilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  entityContext: StudioAIContextPayload;
  defaultWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  overlayMode?: boolean;
  /** Optional controlled resize props (e.g. Module Studio's external width state) */
  width?: number;
  isResizing?: boolean;
  onStartResize?: (e: React.MouseEvent) => void;
}

/**
 * Reusable docked AI Assistant sidebar shared across all Aurora Studios
 * (including Module Studio and Brand Studio).
 * Connects directly to the main Aurora Workspace AI (CompactAIAssistantView)
 * while registering the active Studio asset via ActiveEntityContext.
 */
export const StudioAICopilotDrawer: React.FC<StudioAICopilotDrawerProps> = ({
  isOpen,
  onClose,
  entityContext,
  defaultWidth = 360,
  minWidth = 300,
  maxWidth = 560,
  overlayMode = false,
  width: controlledWidth,
  isResizing: controlledIsResizing,
  onStartResize: controlledStartResize,
}) => {
  const [internalWidth, setInternalWidth] = useState(defaultWidth);
  const [internalIsResizing, setInternalIsResizing] = useState(false);

  const effectiveWidth = controlledWidth ?? internalWidth;
  const effectiveIsResizing = controlledIsResizing ?? internalIsResizing;

  const memoContext = useMemo(() => entityContext, [entityContext]);

  useRegisterActiveEntity(memoContext as any, {
    enabled: isOpen,
    priority: 20,
  });

  const handleInternalResize = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setInternalIsResizing(true);
      const startX = e.clientX;
      const startWidth = internalWidth;

      const onMouseMove = (moveEvt: MouseEvent) => {
        const delta = moveEvt.clientX - startX;
        setInternalWidth(Math.max(minWidth, Math.min(maxWidth, startWidth - delta)));
      };

      const onMouseUp = () => {
        setInternalIsResizing(false);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [internalWidth, minWidth, maxWidth]
  );

  const resizeHandler = controlledStartResize ?? handleInternalResize;

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.aside
          key="studio-ai-copilot-panel"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: effectiveWidth, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={effectiveIsResizing ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          className={
            overlayMode
              ? 'absolute right-0 top-0 bottom-0 z-30 shrink-0 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col h-full overflow-hidden shadow-2xl shadow-black/15 dark:shadow-black/50'
              : 'relative shrink-0 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col h-full overflow-hidden'
          }
        >
          <div
            onMouseDown={resizeHandler}
            className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-500/40 active:bg-indigo-500/60 transition-colors z-30"
            title="Drag to resize AI Assistant"
          />
          <CompactAIAssistantView compactLevel="side" onClose={onClose} />
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
