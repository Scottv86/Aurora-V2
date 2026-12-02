import React from 'react';
import { Layers, LucideIcon } from 'lucide-react';
import { PageLoader } from '../../UI/PageLoader';

export interface BuilderLoaderProps {
  /** Label shown beneath the icon, e.g. "Loading Role Studio..." */
  label?: string;
  /** Optional builder icon */
  icon?: LucideIcon;
  /** Extra container classes */
  className?: string;
}

/**
 * Unified Google-style loader for all Aurora studios.
 * Delegates to the canonical PageLoader in panel mode so studios and platform
 * surfaces share one identical loader implementation.
 */
export const BuilderLoader: React.FC<BuilderLoaderProps> = ({
  label = 'Loading Studio...',
  icon = Layers,
  className,
}) => {
  return (
    <PageLoader
      label={label}
      icon={icon}
      variant="panel"
      showProgressBar
      className={className}
    />
  );
};
