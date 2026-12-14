import React, { useMemo } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  ReactFlowProvider,
  useNodesState,
  useEdgesState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Workflow } from '../../../types/platform';
import { CustomWorkflowNode } from './CustomNode';
import { CustomWorkflowEdge } from './CustomEdge';
import { layoutWorkflowGraph } from './workflowLayout';

const nodeTypes = {
  workflowNode: CustomWorkflowNode,
};

const edgeTypes = {
  workflowEdge: CustomWorkflowEdge,
};

interface WorkflowPreviewProps {
  workflow: Workflow;
  activeNodeId?: string;
  activeNodeIds?: string[];
}

const WorkflowPreviewContent: React.FC<WorkflowPreviewProps> = ({ workflow, activeNodeId, activeNodeIds }) => {
  const activeSet = useMemo(() => {
    const set = new Set<string>();
    if (activeNodeId) set.add(activeNodeId);
    if (activeNodeIds) activeNodeIds.forEach(id => set.add(id));
    return set;
  }, [activeNodeId, activeNodeIds]);

  const laidOut = useMemo(() => {
    const rawNodes = workflow.nodes
      .filter((n) => n.type !== 'ZONE')
      .map((n) => ({
        id: n.id,
        type: 'workflowNode',
        data: {
          label: n.name,
          type: n.type,
          actionType: (n as any).actionType || n.config?.actionType,
          config: n.config || {},
          isStage: n.isStage,
          stageDescription: n.stageDescription,
          substeps: n.substeps || [],
          isActive: activeSet.has(n.id),
          readOnly: true,
        },
        position: n.position || { x: 0, y: 0 },
      }));

    const rawEdges = workflow.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label || e.condition,
      type: 'workflowEdge',
      animated: activeSet.has(e.source),
      className: activeSet.has(e.source) ? 'stroke-indigo-500' : 'stroke-zinc-600',
      data: {
        readOnly: true,
        actionButtonLabel: e.actionButtonLabel,
        buttonVariant: e.buttonVariant,
      },
    }));

    return layoutWorkflowGraph(rawNodes, rawEdges);
  }, [workflow, activeSet]);

  const [nodes, setNodes] = useNodesState(laidOut.nodes);
  const [edges, setEdges] = useEdgesState(laidOut.edges);

  React.useEffect(() => {
    setNodes(laidOut.nodes);
    setEdges(laidOut.edges);
  }, [laidOut, setNodes, setEdges]);

  return (
    <div className="h-full w-full bg-zinc-50 dark:bg-zinc-950 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 shadow-sm">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll
        zoomOnScroll={false}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} className="text-zinc-300 dark:text-zinc-800" />
      </ReactFlow>
    </div>
  );
};

export const WorkflowPreview: React.FC<WorkflowPreviewProps> = (props) => (
  <ReactFlowProvider>
    <WorkflowPreviewContent {...props} />
  </ReactFlowProvider>
);
