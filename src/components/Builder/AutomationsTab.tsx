import React, { useState, useEffect, useMemo, useRef } from 'react';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { useGlobalLists } from '../../hooks/useGlobalList';
import { API_BASE_URL } from '../../config';
import {
  Zap,
  Plus,
  Trash2,
  ChevronDown,
  ChevronLeft,
  Sparkles,
  Play,
  Check,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Undo2,
  Redo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn, flattenFields } from '../../lib/utils';
import { PLATFORM_MODULES } from '../../config/platformModules';
import { DeleteConfirmationModal } from '../Common/DeleteConfirmationModal';
import { getActionDefaultConfig, normalizeActionType } from '../../lib/actionLibrary';
import { BuilderSaveButton } from '../Builders/Common/BuilderSaveButton';
import { useActionPickerData } from '../../hooks/useActionPickerData';
import {
  VisualConditionRow,
  STARTER_RECIPES,
  compileVisualConditions,
  getTriggerSummary,
  getFilterSummary,
  getActionSummary,
} from '../Builders/AutomationBuilder/automationHelpers';
import {
  AutomationStepCard,
  FlowConnector,
} from '../Builders/AutomationBuilder/AutomationStepCard';
import {
  AutomationStepInspector,
  SelectedStepTarget,
  InspectorTab,
} from '../Builders/AutomationBuilder/AutomationStepInspector';

interface AutomationsTabProps {
  moduleId: string | undefined;
  fields?: any[];
  automations: any[];
  setAutomations: React.Dispatch<React.SetStateAction<any[]>>;
  deletedAutomationIds: string[];
  setDeletedAutomationIds: React.Dispatch<React.SetStateAction<string[]>>;
  mode?: 'module' | 'global';
  initialSelectedRuleId?: string | null;
  onSaveRule?: (rule: any) => Promise<void>;
  isSaving?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  draftMode?: boolean;
  onToggleAICopilot?: () => void;
  isAICopilotOpen?: boolean;
}

export const AutomationsTab: React.FC<AutomationsTabProps> = ({
  moduleId,
  fields: propFields = [],
  automations,
  setAutomations,
  deletedAutomationIds,
  setDeletedAutomationIds,
  mode = 'module',
  initialSelectedRuleId,
  onSaveRule,
  isSaving = false,
  onDirtyChange,
  draftMode = false,
  onToggleAICopilot,
  isAICopilotOpen = false,
}) => {
  const actionPickerData = useActionPickerData();
  const { tenant, modules: customModules = [] } = usePlatform();
  const { lists: globalLists = [] } = useGlobalLists();
  const { session } = useAuth();

  if (deletedAutomationIds.length < 0) {
    console.log(deletedAutomationIds);
  }

  const modules = useMemo(() => {
    const existingIds = new Set((customModules || []).map((m: any) => m.id));
    const platformEntries = PLATFORM_MODULES.filter((pm) => !existingIds.has(pm.id)).map((pm) => ({
      id: pm.id,
      name: `${pm.name} (Platform)`,
      type: 'REGISTRY',
      isPlatformModule: true,
      layout: [
        { id: 'name', name: 'name', label: 'Name / Title', type: 'text' },
        { id: 'status', name: 'status', label: 'Status', type: 'select' },
        { id: 'email', name: 'email', label: 'Email', type: 'email' },
        { id: 'amount', name: 'amount', label: 'Amount', type: 'number' },
        { id: 'assigneeId', name: 'assigneeId', label: 'Assignee', type: 'user' },
      ],
    }));
    return [...(customModules || []), ...platformEntries];
  }, [customModules]);

  const triageModule = modules.find(
    (m: any) => m.isIntakeTriage === true || m.config?.isIntakeTriage === true
  );

  // Active rule selection
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(initialSelectedRuleId ?? null);
  useEffect(() => {
    if (initialSelectedRuleId !== undefined) {
      setSelectedRuleId(initialSelectedRuleId);
    }
  }, [initialSelectedRuleId]);

  useEffect(() => {
    if (selectedRuleId === null && automations.length > 0) {
      setSelectedRuleId(automations[0].id);
    }
  }, [automations, selectedRuleId]);

  const selectedRule = useMemo(
    () => automations.find((a) => a.id === selectedRuleId) || null,
    [automations, selectedRuleId]
  );

  // Resolve effective fields for the active rule's module
  const fields = useMemo(() => {
    if (propFields && propFields.length > 0) return propFields;
    const modId = selectedRule?.moduleId || moduleId;
    const targetMod = modules.find((m: any) => m.id === modId);
    return targetMod ? flattenFields(targetMod.layout || []) : [];
  }, [propFields, selectedRule?.moduleId, moduleId, modules]);

  // Derived rule data
  const isActive = selectedRule ? selectedRule.isActive !== false : true;
  const conditions = selectedRule ? selectedRule.conditions || '' : '';
  const actions: any[] = selectedRule ? selectedRule.actions || [] : [];
  const inputsPayload = selectedRule?.inputs || {};
  const visualConditions: VisualConditionRow[] = inputsPayload.visualConditions || [];
  const conditionMatchType: 'AND' | 'OR' = inputsPayload.conditionMatchType || 'AND';

  const triggerConfig = selectedRule?.triggers?.[0];
  const triggerType = triggerConfig
    ? triggerConfig.type === 'MODULE_EVENT'
      ? triggerConfig.on
      : triggerConfig.type
    : 'RECORD_CREATED';

  // Canvas & Inspector UI State
  const [selectedTarget, setSelectedTarget] = useState<SelectedStepTarget>({ type: 'trigger' });
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('inspector');
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [inspectorWidth, setInspectorWidth] = useState(360);
  const [showFilterNode, setShowFilterNode] = useState(false);
  const [isAdvancedCondition, setIsAdvancedCondition] = useState(false);
  const [canvasZoom, setCanvasZoom] = useState(1);
  const canvasViewportRef = useRef<HTMLDivElement>(null);
  const pipelineContentRef = useRef<HTMLDivElement>(null);

  const handleZoomOut = () =>
    setCanvasZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))));
  const handleZoomIn = () =>
    setCanvasZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))));
  const handleZoomReset = () => setCanvasZoom(1);
  const handleFitView = () => {
    const vp = canvasViewportRef.current;
    const content = pipelineContentRef.current;
    if (!vp || !content) {
      setCanvasZoom(1);
      return;
    }
    const availableH = Math.max(200, vp.clientHeight - 112);
    const naturalH = content.scrollHeight;
    if (naturalH <= availableH) {
      setCanvasZoom(1);
    } else {
      const fitted = Math.max(0.5, Math.min(1, Number((availableH / naturalH).toFixed(2))));
      setCanvasZoom(fitted);
    }
    vp.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Compact rule switcher dropdown (for module embedded mode only)
  const [ruleDropdownOpen, setRuleDropdownOpen] = useState(false);
  const ruleDropdownRef = useRef<HTMLDivElement>(null);
  const [ruleToDelete, setRuleToDelete] = useState<any | null>(null);

  // Drag & drop reorder
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Simulation, Runs & DLQ state
  const [simResult, setSimResult] = useState<any | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simInputJson, setSimInputJson] = useState(
    '{\n  "status": "New",\n  "priority": "High",\n  "amount": 5000\n}'
  );
  const [sampleRecords, setSampleRecords] = useState<any[]>([]);
  const [loadingSampleRecords, setLoadingSampleRecords] = useState(false);
  const [undoStack, setUndoStack] = useState<any[]>([]);
  const [redoStack, setRedoStack] = useState<any[]>([]);
  const [isAiModifying, setIsAiModifying] = useState(false);
  const [isTestingRun, setIsTestingRun] = useState(false);
  const [runs, setRuns] = useState<any[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [quarantineItems, setQuarantineItems] = useState<any[]>([]);
  const [queueJobs, setQueueJobs] = useState<any[]>([]);
  const [loadingDlq, setLoadingDlq] = useState(false);
  const [editingQuarantineId, setEditingQuarantineId] = useState<string | null>(null);
  const [editingQuarantinePayload, setEditingQuarantinePayload] = useState<string>('');

  // Close rule dropdown on outside click
  useEffect(() => {
    if (!ruleDropdownOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (ruleDropdownRef.current && !ruleDropdownRef.current.contains(e.target as Node)) {
        setRuleDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [ruleDropdownOpen]);

  // Reset per-rule UI state when switching rules
  useEffect(() => {
    if (selectedRule) {
      if (!draftMode && selectedRule.id && !String(selectedRule.id).startsWith('temp-')) {
        viewRuns(selectedRule);
      } else {
        setRuns([]);
      }
      setSimResult(null);

      const payload = selectedRule.inputs || {};
      const hasVisual = Array.isArray(payload.visualConditions) && payload.visualConditions.length > 0;
      const hasExpr = Boolean(selectedRule.conditions && String(selectedRule.conditions).trim());
      const hasGuard = Boolean(payload.validationRulesetId);

      setIsAdvancedCondition(!hasVisual && hasExpr);
      setShowFilterNode(hasVisual || hasExpr || hasGuard);
      setSelectedTarget({ type: 'trigger' });
      setUndoStack([]);
      setRedoStack([]);
      setSampleRecords([]);
    }
  }, [selectedRuleId]);

  // Live canvas sync when Aurora AI Copilot modifies or creates an automation
  useEffect(() => {
    const onModifying = () => setIsAiModifying(true);
    const onModifyingEnded = () => setIsAiModifying(false);
    const onAutomationUpdated = (e: Event) => {
      const customEvt = e as CustomEvent<{ automation?: any }>;
      const updated = customEvt.detail?.automation;
      setIsAiModifying(false);
      if (!updated || !updated.id) return;

      const prevActionCount = Array.isArray(selectedRule?.actions) ? selectedRule.actions.length : 0;
      if (selectedRule) {
        setUndoStack((prev) => [...prev.slice(-29), JSON.parse(JSON.stringify(selectedRule))]);
        setRedoStack([]);
      }

      setAutomations((prev) => {
        const existsById = prev.some((a) => a.id === updated.id);
        if (existsById) {
          return prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a));
        }
        if (selectedRuleId && String(selectedRuleId).startsWith('temp-')) {
          return prev.map((a) => (a.id === selectedRuleId ? updated : a));
        }
        return [...prev, updated];
      });

      setSelectedRuleId(updated.id);

      const nextActions = Array.isArray(updated.actions) ? updated.actions : [];
      if (nextActions.length > prevActionCount) {
        selectStep({ type: 'action', index: nextActions.length - 1 });
      }
      const hasExpr = Boolean(updated.conditions && String(updated.conditions).trim());
      const hasVisual =
        Array.isArray(updated.inputs?.visualConditions) && updated.inputs.visualConditions.length > 0;
      if (hasExpr || hasVisual) {
        setShowFilterNode(true);
        setIsAdvancedCondition(!hasVisual && hasExpr);
      }

      toast.success('Canvas updated by Aurora AI');
    };

    window.addEventListener('aurora:automation-modifying', onModifying);
    window.addEventListener('aurora:ai-modifying-ended', onModifyingEnded);
    window.addEventListener('aurora:automation-updated', onAutomationUpdated);
    return () => {
      window.removeEventListener('aurora:automation-modifying', onModifying);
      window.removeEventListener('aurora:ai-modifying-ended', onModifyingEnded);
      window.removeEventListener('aurora:automation-updated', onAutomationUpdated);
    };
  }, [selectedRule, selectedRuleId, setAutomations]);

  const hasFilterVisible =
    showFilterNode ||
    visualConditions.length > 0 ||
    Boolean(conditions && String(conditions).trim()) ||
    Boolean(inputsPayload.validationRulesetId);

  const startInspectorResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = inspectorWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      setInspectorWidth(Math.max(300, Math.min(520, startWidth - delta)));
    };
    const onMouseUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Reactive update helpers (with Undo/Redo snapshot history)
  const handleUpdateRuleProperty = (updates: Partial<any>) => {
    if (!selectedRuleId) return;
    if (selectedRule) {
      setUndoStack((prev) => [...prev.slice(-29), JSON.parse(JSON.stringify(selectedRule))]);
      setRedoStack([]);
    }
    onDirtyChange?.(true);
    setAutomations((prev) =>
      prev.map((a) => (a.id === selectedRuleId ? { ...a, ...updates } : a))
    );
  };

  const handleUndo = () => {
    if (!selectedRuleId || undoStack.length === 0 || !selectedRule) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-29), JSON.parse(JSON.stringify(selectedRule))]);
    setAutomations((prev) => prev.map((a) => (a.id === selectedRuleId ? previous : a)));
    onDirtyChange?.(true);
  };

  const handleRedo = () => {
    if (!selectedRuleId || redoStack.length === 0 || !selectedRule) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-29), JSON.parse(JSON.stringify(selectedRule))]);
    setAutomations((prev) => prev.map((a) => (a.id === selectedRuleId ? next : a)));
    onDirtyChange?.(true);
  };

  const handleUpdateInputs = (updates: Partial<any>) => {
    handleUpdateRuleProperty({
      inputs: {
        ...inputsPayload,
        ...updates,
      },
    });
  };

  const setActions = (nextActions: any[]) => handleUpdateRuleProperty({ actions: nextActions });

  const setTriggerType = (newType: string) => {
    const effModId = selectedRule?.moduleId ?? moduleId;
    let triggersPayload: any[] = [];
    if (newType === 'RECORD_CREATED' || newType === 'RECORD_UPDATED') {
      triggersPayload = [{ type: 'MODULE_EVENT', on: newType, moduleId: effModId }];
    } else if (newType === 'QUICK_ACTION') {
      triggersPayload = [{ type: 'QUICK_ACTION', label: selectedRule?.name || '', icon: 'Play' }];
    } else if (newType === 'STATUS_CHANGED') {
      triggersPayload = [{ type: 'STATUS_CHANGED', fromStatus: '', toStatus: '' }];
    } else if (newType === 'RELATION_LINKED') {
      triggersPayload = [{ type: 'RELATION_LINKED', linkedModuleId: '' }];
    } else if (newType === 'FORM_SUBMITTED') {
      triggersPayload = [{ type: 'FORM_SUBMITTED', formId: 'public_form' }];
    } else if (newType === 'CRON') {
      triggersPayload = [{ type: 'CRON', cronExpression: '*/5 * * * *', moduleId: effModId }];
    } else if (newType === 'SLA_AGE') {
      triggersPayload = [{ type: 'SLA_AGE', ageLimitHours: 24, moduleId: effModId }];
    } else if (newType.startsWith('LIST_')) {
      triggersPayload = [{ type: newType, listId: 'ANY' }];
    } else if (newType === 'KPI_THRESHOLD_BREACH') {
      triggersPayload = [{ type: 'KPI_THRESHOLD_BREACH', kpiId: '' }];
    } else if (newType === 'TEST_RUN_FAILED' || newType === 'TEST_RUN_PASSED') {
      triggersPayload = [{ type: newType, suiteId: 'ANY' }];
    } else if (newType === 'INBOUND_WEBHOOK') {
      triggersPayload = [{ type: 'INBOUND_WEBHOOK', secret: '' }];
    } else {
      triggersPayload = [{ type: newType }];
    }
    handleUpdateRuleProperty({ triggers: triggersPayload });
    selectStep({ type: 'trigger' });
  };

  const selectStep = (target: SelectedStepTarget) => {
    setSelectedTarget(target);
    setInspectorTab('inspector');
    setInspectorCollapsed(false);
  };

  const handleToggleActive = (rule: any, event: React.MouseEvent) => {
    event.stopPropagation();
    const updatedActive = !(rule.isActive !== false);
    setAutomations((prev) =>
      prev.map((a) => (a.id === rule.id ? { ...a, isActive: updatedActive } : a))
    );
    onDirtyChange?.(true);
    toast.success(`Automation ${updatedActive ? 'activated' : 'paused'} (save to persist)`);
  };

  const handleCreateRule = () => {
    const tempId = `temp-${Date.now()}`;
    const newRule = {
      id: tempId,
      name: 'New Automation',
      description: '',
      moduleId,
      inputs: {} as any,
      actions: [] as any[],
      triggers: [{ type: 'MODULE_EVENT', on: 'RECORD_CREATED', moduleId }],
      isActive: true,
      conditions: null as string | null,
    };
    setAutomations((prev) => [...prev, newRule]);
    setSelectedRuleId(tempId);
    setRuleDropdownOpen(false);
    onDirtyChange?.(true);
  };

  const confirmDeleteRule = () => {
    if (!ruleToDelete) return;
    const id = ruleToDelete.id;
    if (!String(id).startsWith('temp-')) {
      setDeletedAutomationIds((prev) => [...prev, id]);
    }
    const remaining = automations.filter((a) => a.id !== id);
    setAutomations(remaining);
    if (selectedRuleId === id) {
      setSelectedRuleId(remaining[0]?.id ?? null);
    }
    setRuleToDelete(null);
    onDirtyChange?.(true);
    toast.success('Automation marked for deletion (save to persist)');
  };

  // Filter handlers
  const handleAddFilterStep = () => {
    setShowFilterNode(true);
    if (visualConditions.length === 0 && !isAdvancedCondition) {
      handleAddConditionRow();
    }
    selectStep({ type: 'filter' });
  };

  const handleRemoveFilterStep = () => {
    setShowFilterNode(false);
    setIsAdvancedCondition(false);
    handleUpdateRuleProperty({
      conditions: null,
      inputs: {
        ...inputsPayload,
        visualConditions: [],
        validationRulesetId: undefined,
      },
    });
    if (selectedTarget.type === 'filter') {
      setSelectedTarget({ type: 'trigger' });
    }
  };

  const handleToggleAdvanced = () => {
    const nextVal = !isAdvancedCondition;
    setIsAdvancedCondition(nextVal);
    if (nextVal) {
      const compiled = compileVisualConditions(visualConditions, conditionMatchType, fields);
      handleUpdateRuleProperty({ conditions: compiled });
    } else {
      handleUpdateRuleProperty({ conditions: null });
    }
  };

  const handleAddConditionRow = () => {
    const defaultField = fields[0]?.id || '';
    handleUpdateInputs({
      visualConditions: [
        ...visualConditions,
        {
          id: `cond-${Math.random().toString(36).substring(2, 9)}`,
          fieldId: defaultField,
          operator: 'equals',
          value: '',
        },
      ],
    });
  };

  const handleUpdateConditionRow = (id: string, updates: Partial<VisualConditionRow>) => {
    const next = visualConditions.map((row) => {
      if (row.id !== id) return row;
      const updated = { ...row, ...updates };
      if (updates.fieldId !== undefined) {
        const newField = fields.find(
          (f) => f.id === updates.fieldId || f.name === updates.fieldId
        );
        updated.operator = 'equals';
        updated.value = newField?.type === 'checkbox' || newField?.type === 'boolean' ? 'true' : '';
      }
      return updated;
    });
    handleUpdateInputs({ visualConditions: next });
  };

  const handleRemoveConditionRow = (id: string) => {
    handleUpdateInputs({
      visualConditions: visualConditions.filter((row) => row.id !== id),
    });
  };

  // Action step handlers (supports inserting at any index!)
  const handleInsertAction = (type: string, atIndex?: number | null) => {
    const canonicalType = normalizeActionType(type);
    const newAction = { type: canonicalType, config: getActionDefaultConfig(canonicalType) };
    const nextActions = [...actions];
    const insertIdx =
      typeof atIndex === 'number' && atIndex >= 0 && atIndex <= nextActions.length
        ? atIndex
        : nextActions.length;
    nextActions.splice(insertIdx, 0, newAction);
    setActions(nextActions);
    selectStep({ type: 'action', index: insertIdx });
  };

  const handleChangeActionType = (idx: number, newType: string) => {
    const canonicalType = normalizeActionType(newType);
    const nextActions = [...actions];
    const prevName = nextActions[idx]?.config?.stepName;
    nextActions[idx] = {
      ...nextActions[idx],
      type: canonicalType,
      config: {
        ...getActionDefaultConfig(canonicalType),
        ...(prevName ? { stepName: prevName } : {}),
      },
    };
    setActions(nextActions);
    selectStep({ type: 'action', index: idx });
  };

  const handleRemoveAction = (idx: number) => {
    const nextActions = [...actions];
    nextActions.splice(idx, 1);
    setActions(nextActions);
    if (selectedTarget.type === 'action') {
      if (selectedTarget.index === idx) {
        setSelectedTarget(
          nextActions.length > 0
            ? { type: 'action', index: Math.max(0, idx - 1) }
            : { type: 'trigger' }
        );
      } else if (selectedTarget.index > idx) {
        setSelectedTarget({ type: 'action', index: selectedTarget.index - 1 });
      }
    }
  };

  const handleDuplicateAction = (idx: number) => {
    const cloned = JSON.parse(JSON.stringify(actions[idx]));
    const nextActions = [...actions];
    nextActions.splice(idx + 1, 0, cloned);
    setActions(nextActions);
    selectStep({ type: 'action', index: idx + 1 });
    toast.success('Step duplicated');
  };

  const handleToggleActionDisabled = (idx: number) => {
    const nextActions = [...actions];
    const nextDisabled = !nextActions[idx]?.disabled;
    nextActions[idx] = { ...nextActions[idx], disabled: nextDisabled };
    setActions(nextActions);
    toast.success(nextDisabled ? 'Step muted (will be skipped)' : 'Step enabled');
  };

  // Keyboard shortcuts: Undo/Redo, ArrowUp/ArrowDown step navigation, Delete selected step
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        if (redoStack.length > 0) {
          e.preventDefault();
          handleRedo();
        }
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const order: SelectedStepTarget[] = [{ type: 'trigger' }];
        if (hasFilterVisible) order.push({ type: 'filter' });
        actions.forEach((_, idx) => order.push({ type: 'action', index: idx }));
        if (order.length <= 1) return;

        const curIdx = order.findIndex(
          (item) =>
            item.type === selectedTarget.type &&
            (item.type !== 'action' ||
              (selectedTarget.type === 'action' && item.index === selectedTarget.index))
        );
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          curIdx === -1 ? 0 : Math.max(0, Math.min(order.length - 1, curIdx + delta));
        e.preventDefault();
        selectStep(order[nextIdx]);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedTarget.type === 'action') {
          e.preventDefault();
          handleRemoveAction(selectedTarget.index);
        } else if (selectedTarget.type === 'filter') {
          e.preventDefault();
          handleRemoveFilterStep();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoStack, redoStack, selectedTarget, actions, hasFilterVisible, selectedRule]);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragOverIndex !== index) setDragOverIndex(index);
  };

  const handleDragEnd = () => {
    if (draggedIndex !== null && dragOverIndex !== null && draggedIndex !== dragOverIndex) {
      const reordered = [...actions];
      const [dragged] = reordered.splice(draggedIndex, 1);
      reordered.splice(dragOverIndex, 0, dragged);
      setActions(reordered);

      if (selectedTarget.type === 'action') {
        const currentObj = actions[selectedTarget.index];
        const newIdx = reordered.indexOf(currentObj);
        if (newIdx !== -1) setSelectedTarget({ type: 'action', index: newIdx });
      }
      toast.success('Steps reordered');
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // API Helpers (Dry Run, Live Run, Runs, DLQ)
  const getAuthToken = () =>
    session?.access_token || (import.meta as any).env.VITE_DEV_TOKEN || '';

  const fetchSampleRecords = async () => {
    const effModId = selectedRule?.moduleId || moduleId;
    if (draftMode || !effModId) return;
    setLoadingSampleRecords(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/data/records?moduleId=${encodeURIComponent(effModId)}&limit=5`,
        {
          headers: { 'x-tenant-id': tenant.id || '', Authorization: `Bearer ${getAuthToken()}` },
        }
      );
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : Array.isArray(data?.records) ? data.records : [];
        setSampleRecords(list);
      }
    } catch {
      // non-fatal
    } finally {
      setLoadingSampleRecords(false);
    }
  };

  const viewRuns = async (rule: any) => {
    if (draftMode || !rule || rule.id === 'new' || String(rule.id).startsWith('temp-')) return;
    setLoadingRuns(true);
    setRuns([]);
    setExpandedRunId(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations/${rule.id}/runs`, {
        headers: { 'x-tenant-id': tenant.id || '', Authorization: `Bearer ${getAuthToken()}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRuns(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load execution logs');
    } finally {
      setLoadingRuns(false);
    }
  };

  const handleDryRun = async () => {
    if (!selectedRule) return;
    let parsedInput: Record<string, any> = {};
    try {
      parsedInput = simInputJson.trim() ? JSON.parse(simInputJson) : {};
    } catch {
      toast.error('Sample input must be valid JSON.');
      return;
    }
    setIsSimulating(true);
    setSimResult(null);
    try {
      const targetId =
        selectedRule.id && !String(selectedRule.id).startsWith('temp-') ? selectedRule.id : 'draft';
      const res = await fetch(`${API_BASE_URL}/api/automations/${targetId}/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id || '',
          Authorization: `Bearer ${getAuthToken()}`,
        },
        body: JSON.stringify({ input: parsedInput, automation: selectedRule }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Dry-run simulation failed');
      setSimResult(data);
      toast.success('Dry-run completed (no live data modified)');
    } catch (err: any) {
      toast.error(err?.message || 'Dry-run failed');
    } finally {
      setIsSimulating(false);
    }
  };

  const handleTestRun = async () => {
    if (!selectedRule) return;
    if (draftMode || String(selectedRule.id).startsWith('temp-')) {
      toast.info('Save this automation first, or click Test to run a safe Dry-Run.');
      return;
    }
    if (selectedRule.isActive === false) {
      toast.info('Activate this automation before running a live test.');
      return;
    }
    setIsTestingRun(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations/${selectedRule.id}/trigger`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id || '',
          Authorization: `Bearer ${getAuthToken()}`,
        },
        body: JSON.stringify({ inputs: {} }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to trigger test run');
      }
      toast.success('Live test run triggered');
      setInspectorCollapsed(false);
      setInspectorTab('runs');
      setTimeout(() => viewRuns(selectedRule), 500);
    } catch (err: any) {
      toast.error(err?.message || 'Test run failed');
    } finally {
      setIsTestingRun(false);
    }
  };

  const handleReplayRun = async (runId: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations/runs/${runId}/replay`, {
        method: 'POST',
        headers: { 'x-tenant-id': tenant.id || '', Authorization: `Bearer ${getAuthToken()}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to replay run');
      toast.success('Run replayed');
      if (selectedRule) setTimeout(() => viewRuns(selectedRule), 400);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to replay run');
    }
  };

  const fetchDlq = async () => {
    if (draftMode) return;
    setLoadingDlq(true);
    try {
      const headers = { 'x-tenant-id': tenant.id || '', Authorization: `Bearer ${getAuthToken()}` };
      const [qRes, jRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/automations/quarantine`, { headers }),
        fetch(`${API_BASE_URL}/api/automations/queue`, { headers }),
      ]);
      if (qRes.ok) {
        const qData = await qRes.json();
        setQuarantineItems(Array.isArray(qData) ? qData : []);
      }
      if (jRes.ok) {
        const jData = await jRes.json();
        setQueueJobs(Array.isArray(jData) ? jData : []);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load dead-letter queue');
    } finally {
      setLoadingDlq(false);
    }
  };

  const handleReleaseQuarantine = async (itemId: string) => {
    try {
      let editedPayload: any = undefined;
      if (editingQuarantineId === itemId && editingQuarantinePayload.trim()) {
        try {
          editedPayload = JSON.parse(editingQuarantinePayload);
        } catch {
          toast.error('Edited payload must be valid JSON.');
          return;
        }
      }
      const res = await fetch(`${API_BASE_URL}/api/automations/quarantine/${itemId}/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id || '',
          Authorization: `Bearer ${getAuthToken()}`,
        },
        body: JSON.stringify(editedPayload !== undefined ? { payload: editedPayload } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to release quarantined item');
      toast.success('Quarantined item released and executed');
      setEditingQuarantineId(null);
      setEditingQuarantinePayload('');
      fetchDlq();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to release quarantined item');
    }
  };

  const handleRejectQuarantine = async (itemId: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations/quarantine/${itemId}/reject`, {
        method: 'POST',
        headers: { 'x-tenant-id': tenant.id || '', Authorization: `Bearer ${getAuthToken()}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to reject quarantined item');
      toast.success('Quarantined item rejected');
      fetchDlq();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to reject item');
    }
  };

  const handleReplayQueueJob = async (jobId: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations/queue/${jobId}/replay`, {
        method: 'POST',
        headers: { 'x-tenant-id': tenant.id || '', Authorization: `Bearer ${getAuthToken()}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to replay job');
      toast.success('Job queued for retry');
      fetchDlq();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to replay job');
    }
  };

  // Live plain-English summaries for every node on the canvas
  const triggerSummary = useMemo(
    () =>
      getTriggerSummary(
        triggerConfig,
        triggerType,
        selectedRule?.moduleId ?? moduleId,
        modules,
        globalLists,
        actionPickerData,
        selectedRule?.module?.name
      ),
    [
      triggerConfig,
      triggerType,
      selectedRule?.moduleId,
      selectedRule?.module?.name,
      moduleId,
      modules,
      globalLists,
      actionPickerData,
    ]
  );

  const filterSummary = useMemo(
    () =>
      getFilterSummary(
        visualConditions,
        conditionMatchType,
        isAdvancedCondition,
        conditions,
        fields,
        inputsPayload.validationRulesetId
      ),
    [
      visualConditions,
      conditionMatchType,
      isAdvancedCondition,
      conditions,
      fields,
      inputsPayload.validationRulesetId,
    ]
  );

  const showModuleRuleSwitcher = mode === 'module' && !draftMode;

  return (
    <div className="flex h-full w-full bg-zinc-50/40 dark:bg-zinc-950 overflow-hidden">
      {selectedRule ? (
        <>
          {/* MAIN CANVAS: Clean, Focused Zapier-Style Vertical Flow */}
          <main className="relative flex-1 bg-zinc-50/70 dark:bg-zinc-950 bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:20px_20px] flex flex-col min-w-0 overflow-hidden">
            {/* Slim Google-Style Canvas Control Bar (h-11) */}
            <div className="h-11 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
              {/* Left: Compact Rule Switcher (Module Mode) OR Active Status & Step Count */}
              <div className="flex items-center gap-2.5 min-w-0">
                {showModuleRuleSwitcher && (
                  <div className="relative flex items-center gap-1.5" ref={ruleDropdownRef}>
                    <button
                      type="button"
                      onClick={() => setRuleDropdownOpen((prev) => !prev)}
                      className="inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-800/70 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-900 dark:text-zinc-100 transition-colors cursor-pointer max-w-[240px]"
                    >
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full shrink-0',
                          isActive ? 'bg-emerald-500' : 'bg-zinc-400'
                        )}
                      />
                      <span className="truncate">{selectedRule.name || 'Untitled Automation'}</span>
                      <ChevronDown size={13} className="text-zinc-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={handleCreateRule}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
                      title="Create new automation for this module"
                    >
                      <Plus size={13} />
                      <span>New</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRuleToDelete(selectedRule)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                      title="Delete this automation"
                    >
                      <Trash2 size={13} />
                    </button>

                    {ruleDropdownOpen && (
                      <div className="absolute left-0 top-full mt-1.5 w-72 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg py-1.5 z-40 max-h-72 overflow-y-auto custom-scrollbar">
                        <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                          Module Automations ({automations.length})
                        </div>
                        {automations.map((r) => {
                          const selected = r.id === selectedRule.id;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => {
                                setSelectedRuleId(r.id);
                                setRuleDropdownOpen(false);
                              }}
                              className={cn(
                                'w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer',
                                selected
                                  ? 'bg-indigo-50/80 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-medium'
                                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={cn(
                                    'w-2 h-2 rounded-full shrink-0',
                                    r.isActive !== false ? 'bg-emerald-500' : 'bg-zinc-400'
                                  )}
                                />
                                <span className="truncate">{r.name || 'Untitled Automation'}</span>
                              </div>
                              {selected && <Check size={13} className="text-indigo-500 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Active / Paused Toggle Pill */}
                <button
                  type="button"
                  onClick={(e) => handleToggleActive(selectedRule, e)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer shrink-0',
                    isActive
                      ? 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100/70'
                      : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70'
                  )}
                  title={isActive ? 'Click to pause automation' : 'Click to activate automation'}
                >
                  <span
                    className={cn(
                      'w-1.5 h-1.5 rounded-full',
                      isActive ? 'bg-emerald-500' : 'bg-zinc-400'
                    )}
                  />
                  <span>{isActive ? 'Active' : 'Paused'}</span>
                </button>

                <span className="hidden sm:inline text-xs text-zinc-400 dark:text-zinc-500 truncate">
                  1 trigger{hasFilterVisible ? ' · Filter' : ''} · {actions.length}{' '}
                  {actions.length === 1 ? 'action' : 'actions'}
                </span>

                {isAiModifying && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 animate-pulse shrink-0">
                    <Sparkles size={11} />
                    <span>AI updating canvas...</span>
                  </span>
                )}
              </div>

              {/* Right: Undo/Redo, Live Run, AI, Inspector */}
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center gap-0.5 mr-1">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 transition-colors cursor-pointer"
                    title="Undo (Ctrl+Z)"
                  >
                    <Undo2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoStack.length === 0}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 transition-colors cursor-pointer"
                    title="Redo (Ctrl+Y)"
                  >
                    <Redo2 size={13} />
                  </button>
                </div>

                {!draftMode && (
                  <button
                    type="button"
                    onClick={handleTestRun}
                    disabled={isTestingRun}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                    title="Execute a live test run of this automation"
                  >
                    <Play size={12} className="text-emerald-500" />
                    <span>{isTestingRun ? 'Running...' : 'Live Run'}</span>
                  </button>
                )}

                {onToggleAICopilot && (
                  <button
                    type="button"
                    onClick={onToggleAICopilot}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                      isAICopilotOpen
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                        : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    )}
                    title="Open Aurora AI Copilot"
                  >
                    <Sparkles size={13} className="text-indigo-500" />
                    <span>AI</span>
                  </button>
                )}

                {onSaveRule && (
                  <BuilderSaveButton
                    onClick={() => onSaveRule(selectedRule)}
                    isSaving={isSaving}
                    hasChanges
                    title="Save Automation"
                  />
                )}

                {inspectorCollapsed && (
                  <button
                    type="button"
                    onClick={() => setInspectorCollapsed(false)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 transition-colors cursor-pointer"
                  >
                    <ChevronLeft size={13} />
                    <span>Inspector</span>
                  </button>
                )}
              </div>
            </div>

            {/* Centered Vertical Zapier-Style Pipeline Canvas */}
            <div
              ref={canvasViewportRef}
              onClick={() => selectStep({ type: 'settings' })}
              onWheel={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  e.preventDefault();
                  if (e.deltaY < 0) handleZoomIn();
                  else if (e.deltaY > 0) handleZoomOut();
                }
              }}
              className="flex-1 overflow-auto px-4 sm:px-8 pt-8 pb-24 custom-scrollbar"
            >
              <div
                ref={pipelineContentRef}
                style={{
                  transform: `scale(${canvasZoom})`,
                  transformOrigin: 'top center',
                }}
                className="max-w-xl mx-auto flex flex-col items-center transition-transform duration-150 ease-out"
              >
                {/* 1. TRIGGER CARD */}
                <AutomationStepCard
                  roleLabel="1. Trigger"
                  roleTone="trigger"
                  summaryInfo={triggerSummary}
                  isSelected={
                    selectedTarget.type === 'trigger' || selectedTarget.type === 'pick_trigger'
                  }
                  onSelect={() => selectStep({ type: 'trigger' })}
                  onChangeTrigger={() => selectStep({ type: 'pick_trigger' })}
                />

                {/* Connector after Trigger (offers "+ Add filter" when no filter exists yet) */}
                <FlowConnector
                  onInsertAction={() => selectStep({ type: 'pick_action', insertIndex: 0 })}
                  showAddFilter={!hasFilterVisible}
                  onAddFilter={handleAddFilterStep}
                  isPickingHere={
                    selectedTarget.type === 'pick_action' &&
                    selectedTarget.insertIndex === 0 &&
                    !hasFilterVisible
                  }
                  insertTitle="Insert step after trigger"
                />

                {/* OPTIONAL FILTER CARD (Hidden until added) */}
                {hasFilterVisible && (
                  <>
                    <AutomationStepCard
                      roleLabel="Filter"
                      roleTone="filter"
                      summaryInfo={filterSummary}
                      isSelected={selectedTarget.type === 'filter'}
                      onSelect={() => selectStep({ type: 'filter' })}
                      onDelete={handleRemoveFilterStep}
                    />
                    <FlowConnector
                      onInsertAction={() => selectStep({ type: 'pick_action', insertIndex: 0 })}
                      isPickingHere={
                        selectedTarget.type === 'pick_action' && selectedTarget.insertIndex === 0
                      }
                      insertTitle="Insert first action"
                    />
                  </>
                )}

                {/* ACTION STEPS */}
                {actions.length === 0 ? (
                  <div className="w-full space-y-4">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectStep({ type: 'pick_action', insertIndex: 0 });
                      }}
                      className={cn(
                        'w-full p-5 rounded-2xl border-2 border-dashed transition-all flex items-center gap-3.5 text-left cursor-pointer group',
                        selectedTarget.type === 'pick_action'
                          ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-500/10 ring-4 ring-indigo-500/10'
                          : 'border-zinc-300/90 dark:border-zinc-700/90 bg-white/80 dark:bg-zinc-900/60 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-white dark:hover:bg-zinc-900'
                      )}
                    >
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <Plus size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                          2. Action
                        </div>
                        <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          Choose what happens next
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Create or update records, send emails, call webhooks, or invoke an AI agent.
                        </p>
                      </div>
                    </button>

                    {/* One-Click Starter Recipes */}
                    <div className="space-y-2 pt-1">
                      <div className="text-[11px] font-medium text-zinc-400 text-center">
                        Or start from a recipe
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {STARTER_RECIPES.map((recipe) => (
                          <button
                            key={recipe.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const built = recipe.buildActions();
                              setActions(built);
                              selectStep({ type: 'action', index: 0 });
                              toast.success(`Added "${recipe.title}" recipe`);
                            }}
                            className="p-3 rounded-xl bg-white/90 dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:shadow-2xs text-left transition-all cursor-pointer group"
                          >
                            <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {recipe.title}
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                              {recipe.desc}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {actions.map((action, idx) => {
                      const summaryInfo = getActionSummary(action, modules, actionPickerData);
                      const simLog = Array.isArray(simResult?.stepLogs)
                        ? simResult.stepLogs[idx]
                        : null;
                      const retries = action.config?.maxRetries;
                      const metaBadge =
                        retries && retries > 0
                          ? `${retries} ${retries === 1 ? 'retry' : 'retries'}`
                          : action.onError === 'continue'
                          ? 'Continue on error'
                          : action.onError === 'dead_letter'
                          ? 'DLQ on error'
                          : null;
                      const isLastAction = idx === actions.length - 1;

                      return (
                        <React.Fragment key={idx}>
                          <AutomationStepCard
                            roleLabel={`${idx + 2}. Action`}
                            roleTone="action"
                            summaryInfo={summaryInfo}
                            isSelected={
                              (selectedTarget.type === 'action' && selectedTarget.index === idx) ||
                              (selectedTarget.type === 'change_action' && selectedTarget.index === idx)
                            }
                            onSelect={() => selectStep({ type: 'action', index: idx })}
                            simStatus={simLog?.status ?? null}
                            metaBadge={metaBadge}
                            disabled={Boolean(action.disabled)}
                            onToggleDisabled={() => handleToggleActionDisabled(idx)}
                            onDuplicate={() => handleDuplicateAction(idx)}
                            onDelete={() => handleRemoveAction(idx)}
                            draggable
                            isDragging={draggedIndex === idx}
                            isDragOver={dragOverIndex === idx}
                            onDragStart={(e) => handleDragStart(e, idx)}
                            onDragOver={(e) => handleDragOver(e, idx)}
                            onDragEnd={handleDragEnd}
                          />
                          <FlowConnector
                            onInsertAction={
                              isLastAction
                                ? undefined
                                : () => selectStep({ type: 'pick_action', insertIndex: idx + 1 })
                            }
                            hidePlusButton={isLastAction}
                            showArrow={!isLastAction}
                            isPickingHere={
                              selectedTarget.type === 'pick_action' &&
                              selectedTarget.insertIndex === idx + 1
                            }
                            insertTitle={`Insert step after Step ${idx + 2}`}
                          />
                        </React.Fragment>
                      );
                    })}

                    {/* Clean End-of-Flow Add Step Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectStep({ type: 'pick_action', insertIndex: actions.length });
                      }}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-dashed text-xs font-medium shadow-2xs transition-all cursor-pointer',
                        selectedTarget.type === 'pick_action' &&
                          selectedTarget.insertIndex === actions.length
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-4 ring-indigo-500/10'
                          : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 text-zinc-600 dark:text-zinc-300'
                      )}
                    >
                      <Plus size={14} className="text-indigo-500" />
                      <span>Add step</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Compact Floating Bottom-Center Zoom & View Pill (Matches Workflow Studio) */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 px-1.5 py-1 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800 rounded-full shadow-md"
            >
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={canvasZoom <= 0.5}
                className="p-1.5 rounded-full text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors cursor-pointer"
                title="Zoom out (Ctrl + Scroll)"
              >
                <ZoomOut size={13} />
              </button>
              <button
                type="button"
                onClick={handleZoomReset}
                className="px-2 py-1 rounded-full text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer min-w-[44px]"
                title="Reset to 100%"
              >
                {Math.round(canvasZoom * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={canvasZoom >= 1.5}
                className="p-1.5 rounded-full text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors cursor-pointer"
                title="Zoom in (Ctrl + Scroll)"
              >
                <ZoomIn size={13} />
              </button>
              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />
              <button
                type="button"
                onClick={handleFitView}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Fit automation in view"
              >
                <Maximize2 size={12} />
                <span>Fit</span>
              </button>
            </div>
          </main>

          {/* UNIFIED RIGHT-SIDE STEP INSPECTOR */}
          {!inspectorCollapsed && (
            <AutomationStepInspector
              width={inspectorWidth}
              onStartResize={startInspectorResize}
              onCollapse={() => setInspectorCollapsed(true)}
              activeTab={inspectorTab}
              onTabChange={setInspectorTab}
              selectedTarget={selectedTarget}
              onSelectTarget={setSelectedTarget}
              draftMode={draftMode}
              mode={mode}
              moduleId={moduleId}
              selectedRule={selectedRule}
              fields={fields}
              modules={modules}
              globalLists={globalLists}
              triageModule={triageModule}
              actionPickerData={actionPickerData}
              triggerType={triggerType}
              triggerConfig={triggerConfig}
              visualConditions={visualConditions}
              conditionMatchType={conditionMatchType}
              isAdvancedCondition={isAdvancedCondition}
              conditions={conditions}
              actions={actions}
              onUpdateRuleProperty={handleUpdateRuleProperty}
              onUpdateInputs={handleUpdateInputs}
              onSetTriggerType={setTriggerType}
              onOpenTriggerPicker={() => selectStep({ type: 'pick_trigger' })}
              onToggleActive={handleToggleActive}
              onToggleAdvancedCondition={handleToggleAdvanced}
              onAddConditionRow={handleAddConditionRow}
              onUpdateConditionRow={handleUpdateConditionRow}
              onRemoveConditionRow={handleRemoveConditionRow}
              onSetConditionMatchType={(m) => handleUpdateInputs({ conditionMatchType: m })}
              onRemoveFilter={handleRemoveFilterStep}
              onUpdateActions={setActions}
              onRemoveAction={handleRemoveAction}
              onDuplicateAction={handleDuplicateAction}
              onToggleActionDisabled={handleToggleActionDisabled}
              onInsertAction={(actId, atIdx) => handleInsertAction(actId, atIdx)}
              onChangeActionType={handleChangeActionType}
              onAddFilterStep={handleAddFilterStep}
              hasFilterVisible={hasFilterVisible}
              onDirtyChange={onDirtyChange}
              sampleRecords={sampleRecords}
              loadingSampleRecords={loadingSampleRecords}
              onFetchSampleRecords={fetchSampleRecords}
              simInputJson={simInputJson}
              setSimInputJson={setSimInputJson}
              isSimulating={isSimulating}
              simResult={simResult}
              onRunDryRun={handleDryRun}
              runs={runs}
              loadingRuns={loadingRuns}
              expandedRunId={expandedRunId}
              setExpandedRunId={setExpandedRunId}
              onRefreshRuns={() => viewRuns(selectedRule)}
              onReplayRun={handleReplayRun}
              quarantineItems={quarantineItems}
              queueJobs={queueJobs}
              loadingDlq={loadingDlq}
              editingQuarantineId={editingQuarantineId}
              setEditingQuarantineId={setEditingQuarantineId}
              editingQuarantinePayload={editingQuarantinePayload}
              setEditingQuarantinePayload={setEditingQuarantinePayload}
              onRefreshDlq={fetchDlq}
              onReleaseQuarantine={handleReleaseQuarantine}
              onRejectQuarantine={handleRejectQuarantine}
              onReplayQueueJob={handleReplayQueueJob}
            />
          )}
        </>
      ) : (
        /* Empty Workspace State (e.g., Module has 0 local automations yet) */
        <div className="flex-1 flex flex-col overflow-hidden bg-zinc-50/70 dark:bg-zinc-950 bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:20px_20px]">
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-sm text-center space-y-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 shadow-xs">
              <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-500/15 rounded-2xl flex items-center justify-center mx-auto">
                <Zap size={22} className="text-indigo-600 dark:text-indigo-400" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Build your first automation
                </h3>
                <p className="text-zinc-500 text-xs leading-relaxed">
                  Connect a trigger event to automated actions — like sending notifications, updating records, or calling AI agents.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateRule}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <Plus size={14} />
                <span>Create Automation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (for module mode switcher) */}
      <DeleteConfirmationModal
        isOpen={Boolean(ruleToDelete)}
        onClose={() => setRuleToDelete(null)}
        onConfirm={confirmDeleteRule}
        title="Delete Automation"
        description="Are you sure you want to remove this automation rule? Changes take effect when you save."
        itemName={ruleToDelete?.name}
      />
    </div>
  );
};
