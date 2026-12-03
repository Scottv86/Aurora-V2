import React from 'react';
import { BaseEdge, getSmoothStepPath } from '@xyflow/react';

export const OrgEdge: React.FC<any> = ({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  data,
}) => {
  const isHighlighted = Boolean(data?.isHighlighted);
  const isDimmed = Boolean(data?.isDimmed);
  const isCrossLink = Boolean(data?.isCrossLink);
  const isDashed = Boolean(data?.isDashed);
  const accentHex: string | undefined = data?.accentHex;

  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const strokeColor = isCrossLink
    ? accentHex || '#8b5cf6'
    : isHighlighted
      ? accentHex || '#6366f1'
      : undefined;

  return (
    <BaseEdge
      path={edgePath}
      style={{
        ...style,
        strokeWidth: isHighlighted || isCrossLink ? 2.25 : 1.5,
        stroke: strokeColor || 'var(--org-edge-stroke, #cbd5e1)',
        strokeDasharray: isCrossLink ? '5 4' : isDashed ? '4 4' : undefined,
        opacity: isDimmed ? 0.18 : isCrossLink ? 0.85 : isHighlighted ? 1 : 0.8,
        transition: 'stroke 180ms ease, opacity 180ms ease, stroke-width 180ms ease',
      }}
    />
  );
};
