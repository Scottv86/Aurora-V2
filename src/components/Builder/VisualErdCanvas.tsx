import React from 'react';
import { SystemMapCanvas } from '../SystemMap/SystemMapCanvas';

/**
 * Backwards-compatible wrapper used by ModuleEditor.
 * Opens directly into Interactive Data Schema (ERD) mode, with one-click
 * switching into the full tenancy-wide System Map.
 */
export const VisualErdCanvas: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  return <SystemMapCanvas initialMode="erd" isOverlay={true} onClose={onClose} />;
};

export default VisualErdCanvas;
