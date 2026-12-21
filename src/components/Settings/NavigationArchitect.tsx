import { useState, useEffect, useRef, ReactNode } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  horizontalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVertical,
  Trash2,
  Eye,
  EyeOff,
  Edit3,
  Check,
  X,
  FolderPlus,
  Compass,
  CornerDownRight,
  ChevronLeft,
  ChevronRight,
  Settings,
  SlidersHorizontal,
  Pencil,
  Play,
  PanelLeft,
  PanelLeftClose,
  PanelTop,
  Home,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../UI/Primitives';
import { cn } from '../../lib/utils';
import { MenuItem, MenuSection } from '../../types/menu';
import { WorkspaceSidebarMenu } from '../Navigation/WorkspaceSidebarMenu';
import { TopMegaMenu } from '../Navigation/TopMegaMenu';

interface Props {
  sections: MenuSection[];
  onChange: (sections: MenuSection[]) => void;
  layout: 'sidebar' | 'slim' | 'top';
  showBreadcrumbs?: boolean;
  modules?: any[];
  selectedItemId?: string | null;
  onSelectItem?: (itemId: string | null) => void;
  onDropToolboxItem?: (sectionId: string, toolData: any) => void;
  canvasMode?: 'edit' | 'preview';
  onCanvasModeChange?: (mode: 'edit' | 'preview') => void;
  hideFloatingToolbar?: boolean;
  brokenItemIds?: Set<string>;
  searchQuery?: string;
}

export const NavigationArchitect = ({
  sections,
  onChange,
  layout,
  showBreadcrumbs = true,
  selectedItemId,
  onSelectItem,
  onDropToolboxItem,
  canvasMode: controlledCanvasMode,
  onCanvasModeChange,
  hideFloatingToolbar = false,
  brokenItemIds,
  searchQuery,
}: Props) => {
  const [internalCanvasMode, setInternalCanvasMode] = useState<'edit' | 'preview'>('edit');
  const canvasMode = controlledCanvasMode ?? internalCanvasMode;
  const setCanvasMode = (m: 'edit' | 'preview') => {
    if (onCanvasModeChange) onCanvasModeChange(m);
    else setInternalCanvasMode(m);
  };
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);

  // Real menu interactive states
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [previewActivePath, setPreviewActivePath] = useState<string | null>(null);

  // Slim sidebar hover + pin state
  const [slimPinnedOpen, setSlimPinnedOpen] = useState(false);
  const [isSlimHovered, setIsSlimHovered] = useState(false);
  const slimHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Top menu active dropdown state (pinned open in edit mode)
  const [activeTopSectionId, setActiveTopSectionId] = useState<string | null>(
    () => sections[0]?.id ?? null
  );

  // Inline section title editing
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionTitleInput, setSectionTitleInput] = useState('');

  useEffect(() => {
    return () => {
      if (slimHoverTimerRef.current) clearTimeout(slimHoverTimerRef.current);
    };
  }, []);

  // Keep activeTopSectionId valid when sections change
  useEffect(() => {
    if (layout === 'top' && canvasMode === 'edit') {
      if (activeTopSectionId && !sections.some((s) => s.id === activeTopSectionId)) {
        setActiveTopSectionId(sections[0]?.id ?? null);
      }
    }
  }, [sections, layout, canvasMode, activeTopSectionId]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const toggleExpand = (id: string) => {
    setExpandedItems((prev) => {
      const current = canvasMode === 'edit' ? prev[id] !== false : Boolean(prev[id]);
      return { ...prev, [id]: !current };
    });
  };

  const toggleSectionCollapse = (key: string) => {
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSlimMouseEnter = () => {
    if (slimHoverTimerRef.current) {
      clearTimeout(slimHoverTimerRef.current);
      slimHoverTimerRef.current = null;
    }
    setIsSlimHovered(true);
  };

  const handleSlimMouseLeave = () => {
    if (slimHoverTimerRef.current) clearTimeout(slimHoverTimerRef.current);
    slimHoverTimerRef.current = setTimeout(() => {
      setIsSlimHovered(false);
    }, 150);
  };

  // --- CRUD helpers ---
  const addSection = () => {
    const newSection: MenuSection = {
      id: `section-${Date.now()}`,
      title: 'New Category',
      items: [],
    };
    onChange([...sections, newSection]);
    if (layout === 'top') {
      setActiveTopSectionId(newSection.id);
    }
  };

  const removeSection = (sectionId: string) => {
    onChange(sections.filter((s) => s.id !== sectionId));
    if (activeTopSectionId === sectionId) {
      setActiveTopSectionId(null);
    }
  };

  const updateSectionTitle = (sectionId: string, title: string) => {
    onChange(sections.map((s) => (s.id === sectionId ? { ...s, title } : s)));
  };

  const startEditingSection = (section: MenuSection) => {
    setEditingSectionId(section.id);
    setSectionTitleInput(section.title);
  };

  const commitSectionTitle = (section: MenuSection) => {
    if (sectionTitleInput.trim()) {
      updateSectionTitle(section.id, sectionTitleInput.trim());
    }
    setEditingSectionId(null);
  };

  const removeItem = (sectionId: string, itemId: string, parentId?: string) => {
    onChange(
      sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        if (parentId) {
          return {
            ...sec,
            items: sec.items.map((it) =>
              it.id === parentId
                ? { ...it, children: (it.children || []).filter((c) => c.id !== itemId) }
                : it
            ),
          };
        }
        return {
          ...sec,
          items: sec.items.filter((i) => i.id !== itemId),
        };
      })
    );
    if (selectedItemId === itemId) {
      onSelectItem?.(null);
    }
  };

  const updateItem = (
    sectionId: string,
    itemId: string,
    updates: Partial<MenuItem>,
    parentId?: string
  ) => {
    onChange(
      sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        if (parentId) {
          return {
            ...sec,
            items: sec.items.map((it) =>
              it.id === parentId
                ? {
                    ...it,
                    children: (it.children || []).map((c) =>
                      c.id === itemId ? { ...c, ...updates } : c
                    ),
                  }
                : it
            ),
          };
        }
        return {
          ...sec,
          items: sec.items.map((item) => (item.id === itemId ? { ...item, ...updates } : item)),
        };
      })
    );
  };

  const indentItem = (sectionId: string, itemIndex: number) => {
    if (itemIndex === 0) return;
    onChange(
      sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const items = [...sec.items];
        const targetItem = items[itemIndex];
        const parentItem = { ...items[itemIndex - 1] };
        parentItem.children = [...(parentItem.children || []), targetItem];
        items[itemIndex - 1] = parentItem;
        items.splice(itemIndex, 1);
        return { ...sec, items };
      })
    );
  };

  const outdentItem = (sectionId: string, parentItemId: string, childId: string) => {
    onChange(
      sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const items = [...sec.items];
        const parentIndex = items.findIndex((i) => i.id === parentItemId);
        if (parentIndex === -1) return sec;
        const parentItem = { ...items[parentIndex] };
        const childItem = parentItem.children?.find((c) => c.id === childId);
        if (!childItem) return sec;
        parentItem.children = parentItem.children?.filter((c) => c.id !== childId);
        items[parentIndex] = parentItem;
        items.splice(parentIndex + 1, 0, childItem);
        return { ...sec, items };
      })
    );
  };

  // --- DnD helpers ---
  const findContainer = (id: string): string | null => {
    if (sections.some((s) => s.id === id)) return id;
    for (const sec of sections) {
      if (sec.items?.some((i) => i.id === id || i.children?.some((c) => c.id === id))) {
        return sec.id;
      }
    }
    return null;
  };

  const findItem = (id: string): MenuItem | null => {
    for (const sec of sections) {
      for (const item of sec.items || []) {
        if (item.id === id) return item;
        if (item.children) {
          const child = item.children.find((c) => c.id === id);
          if (child) return child;
        }
      }
    }
    return null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const isSectionDrag = sections.some((s) => s.id === activeId);
    if (isSectionDrag) return;

    const activeContainer = findContainer(activeId);
    const overContainer = findContainer(overId);

    if (!activeContainer || !overContainer || activeContainer === overContainer) return;

    const sourceSection = sections.find((s) => s.id === activeContainer);
    const targetSection = sections.find((s) => s.id === overContainer);
    if (!sourceSection || !targetSection) return;

    const activeItem = sourceSection.items.find((i) => i.id === activeId);
    if (!activeItem) return;

    const newSourceItems = sourceSection.items.filter((i) => i.id !== activeId);
    const overIndex = targetSection.items.findIndex((i) => i.id === overId);
    const newTargetItems = [...targetSection.items];

    if (overIndex >= 0) {
      newTargetItems.splice(overIndex, 0, activeItem);
    } else {
      newTargetItems.push(activeItem);
    }

    onChange(
      sections.map((s) => {
        if (s.id === activeContainer) return { ...s, items: newSourceItems };
        if (s.id === overContainer) return { ...s, items: newTargetItems };
        return s;
      })
    );

    if (layout === 'top') {
      setActiveTopSectionId(overContainer);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const isSectionDrag = sections.some((s) => s.id === activeId);
    if (isSectionDrag) {
      const targetSectionId = findContainer(overId);
      if (targetSectionId) {
        const oldIndex = sections.findIndex((s) => s.id === activeId);
        const newIndex = sections.findIndex((s) => s.id === targetSectionId);
        if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
          onChange(arrayMove(sections, oldIndex, newIndex));
        }
      }
      return;
    }

    const activeContainer = findContainer(activeId);
    const overContainer = findContainer(overId);
    if (!activeContainer || !overContainer) return;

    if (activeContainer === overContainer) {
      const section = sections.find((s) => s.id === activeContainer);
      if (!section) return;

      const deltaX = event.delta?.x || 0;

      // 1. Check if dragged item is a nested child being dragged left to outdent
      const parentOfActive = section.items.find((it) => it.children?.some((c) => c.id === activeId));
      if (parentOfActive) {
        if (deltaX < -28) {
          outdentItem(activeContainer, parentOfActive.id, activeId);
          toast.success('Moved item to top level');
        }
        return;
      }

      const oldIndex = section.items.findIndex((i) => i.id === activeId);
      const newIndex = section.items.findIndex((i) => i.id === overId);

      // 2. Drag-onto-item nesting: dragging right (deltaX > 32) onto another top-level item nests it as a child
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex && deltaX > 32) {
        const draggedItem = section.items[oldIndex];
        const targetParent = section.items[newIndex];
        if (!draggedItem.isSubtitle && !targetParent.isSubtitle) {
          const updatedItems = section.items
            .filter((it) => it.id !== draggedItem.id)
            .map((it) =>
              it.id === targetParent.id
                ? { ...it, children: [...(it.children || []), draggedItem] }
                : it
            );
          onChange(
            sections.map((s) => (s.id === activeContainer ? { ...s, items: updatedItems } : s))
          );
          setExpandedItems((prev) => ({ ...prev, [targetParent.id]: true }));
          toast.success(`Nested "${draggedItem.label}" inside "${targetParent.label}"`);
          return;
        }
      }

      // 3. Dragging right in place (onto self) nests under the item directly above
      if (oldIndex > 0 && oldIndex === newIndex && deltaX > 36) {
        indentItem(activeContainer, oldIndex);
        toast.success(`Nested "${section.items[oldIndex].label}" inside "${section.items[oldIndex - 1].label}"`);
        return;
      }

      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        const reordered = arrayMove(section.items, oldIndex, newIndex);
        onChange(
          sections.map((s) => (s.id === activeContainer ? { ...s, items: reordered } : s))
        );
      }
    }
  };

  const handleToolboxDropOnSection = (sectionId: string, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverSectionId(null);
    const rawData = e.dataTransfer.getData('application/json');
    if (rawData && onDropToolboxItem) {
      try {
        const data = JSON.parse(rawData);
        onDropToolboxItem(sectionId, data);
        if (layout === 'top') {
          setActiveTopSectionId(sectionId);
        }
      } catch (err) {
        console.error('Failed to parse dropped toolbox data:', err);
      }
    }
  };

  const handlePreviewItemClick = (item: MenuItem) => {
    if (item.to) {
      setPreviewActivePath(item.to);
      toast.info(`Preview: "${item.label}" → ${item.to}`, { duration: 2200 });
    } else {
      toast.info(`Preview: "${item.label}" (no route set)`, { duration: 2000 });
    }
  };

  const isEditMode = canvasMode === 'edit';
  const isSlimExpanded =
    layout === 'slim'
      ? isEditMode
        ? slimPinnedOpen || isSlimHovered || Boolean(dragOverSectionId)
        : isSlimHovered
      : true;
  const sidebarCollapsed = layout === 'slim' && !isSlimExpanded;
  const isSlimOverlay = layout === 'slim' && isSlimExpanded && (!slimPinnedOpen || !isEditMode);

  const activeDragItem = activeDragId ? findItem(activeDragId) : null;
  const activeDragSection = activeDragId ? sections.find((s) => s.id === activeDragId) : null;

  const layoutLabel =
    layout === 'top'
      ? 'Top Mega Menu'
      : layout === 'slim'
        ? 'Slim Rail (64px)'
        : 'Standard Sidebar (256px)';

  const LayoutIcon =
    layout === 'top' ? PanelTop : layout === 'slim' ? PanelLeftClose : PanelLeft;

  const visibleSections = searchQuery && searchQuery.trim()
    ? sections
        .map((sec) => {
          const q = searchQuery.toLowerCase().trim();
          const secMatches = sec.title.toLowerCase().includes(q);
          const filteredItems = (sec.items || []).filter(
            (it) =>
              secMatches ||
              it.label.toLowerCase().includes(q) ||
              (it.to || '').toLowerCase().includes(q) ||
              (it.children || []).some((c) => c.label.toLowerCase().includes(q))
          );
          return { ...sec, items: filteredItems };
        })
        .filter((sec) => sec.items.length > 0)
    : sections;

  return (
    <div className="max-w-5xl mx-auto space-y-4 select-none">
      {/* Floating Studio Canvas Control Bar */}
      {!hideFloatingToolbar && (
      <div
        className="flex items-center justify-between gap-3 flex-wrap"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5">
          {/* Edit | Preview Segmented Toggle */}
          <div className="inline-flex items-center bg-white/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-xl p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setCanvasMode('edit')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                isEditMode
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              )}
            >
              <Pencil size={12} />
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setCanvasMode('preview');
                setEditingSectionId(null);
                onSelectItem?.(null);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                !isEditMode
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              )}
            >
              <Play size={12} />
              Preview
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/75 dark:bg-zinc-900/75 border border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            <LayoutIcon size={13} className="text-indigo-500" />
            <span>{layoutLabel}</span>
            <span className="text-zinc-300 dark:text-zinc-700">•</span>
            <span>{sections.length} {sections.length === 1 ? 'section' : 'sections'}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {layout === 'slim' && isEditMode && (
            <button
              type="button"
              onClick={() => setSlimPinnedOpen((v) => !v)}
              className={cn(
                'h-8 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer',
                slimPinnedOpen
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-600 dark:text-indigo-400'
                  : 'bg-white/90 dark:bg-zinc-900/90 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
              )}
              title="Pin rail expanded while editing"
            >
              {slimPinnedOpen ? <PanelLeftClose size={13} /> : <PanelLeft size={13} />}
              <span>{slimPinnedOpen ? 'Collapse to 64px' : 'Pin Expanded'}</span>
            </button>
          )}

          {isEditMode && (
            <Button
              onClick={addSection}
              variant="secondary"
              size="sm"
              className="h-8 gap-1.5 text-xs font-semibold shadow-2xs"
            >
              <FolderPlus size={14} className="text-indigo-500" />
              Add Section
            </Button>
          )}
        </div>
      </div>
      )}

      {/* Faded Workspace Shell Preview floating over the dotted Studio canvas */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="relative rounded-2xl border border-zinc-200/60 dark:border-zinc-800/60 bg-white/25 dark:bg-zinc-900/20">
          {/* Faded Mockup Top Navbar (clearly ghosted & non-interactive) */}
          <div className="h-[52px] rounded-t-2xl border-b border-zinc-200/50 dark:border-zinc-800/50 bg-white/40 dark:bg-zinc-900/40 px-4 flex items-center justify-between pointer-events-none select-none opacity-60">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-lg bg-zinc-300/70 dark:bg-zinc-700/70" />
              <div className="w-20 h-3 rounded-md bg-zinc-300/70 dark:bg-zinc-700/70" />
              <span className="ml-2 text-[10px] font-medium text-zinc-500 dark:text-zinc-400 border border-dashed border-zinc-300 dark:border-zinc-700 px-2 py-0.5 rounded-full">
                Live Workspace Preview
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-2 w-56 h-7 rounded-lg bg-zinc-200/50 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-700/50 px-2.5">
              <div className="w-3 h-3 rounded-full bg-zinc-300/80 dark:bg-zinc-700/80" />
              <div className="w-24 h-2 rounded bg-zinc-300/60 dark:bg-zinc-700/60" />
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-zinc-200/70 dark:bg-zinc-800/70" />
              <div className="w-6 h-6 rounded-lg bg-zinc-200/70 dark:bg-zinc-800/70" />
              <div className="w-7 h-7 rounded-full bg-zinc-300/70 dark:bg-zinc-700/70" />
            </div>
          </div>

          {/* ============================================================ */}
          {/* TOP MEGA MENU LAYOUT                                         */}
          {/* ============================================================ */}
          {layout === 'top' ? (
            <div className="relative">
              {/* REAL TopMegaMenu Bar (100% opaque, crisp, true production chrome) */}
              <div
                className="relative z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 h-12 flex items-center px-6 w-full shadow-xs"
                onClick={(e) => e.stopPropagation()}
              >
                <SortableContext
                  items={sections.map((s) => s.id)}
                  strategy={horizontalListSortingStrategy}
                >
                  <TopMegaMenu
                    menuConfig={{ sections: visibleSections }}
                    isDeveloper={false}
                    studio={{
                      mode: canvasMode,
                      selectedItemId,
                      activeSectionId: activeTopSectionId,
                      onActiveSectionChange: setActiveTopSectionId,
                      onSelectItem,
                      onPreviewItemClick: handlePreviewItemClick,
                      renderSectionTabWrapper: (section, _sIndex, _isOpen, content) => (
                        <SortableTopSectionTab
                          section={section}
                          isDragOver={dragOverSectionId === section.id}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'copy';
                            if (dragOverSectionId !== section.id) {
                              setDragOverSectionId(section.id);
                            }
                          }}
                          onDragLeave={() => {
                            if (dragOverSectionId === section.id) setDragOverSectionId(null);
                          }}
                          onDrop={(e) => handleToolboxDropOnSection(section.id, e)}
                        >
                          {content}
                        </SortableTopSectionTab>
                      ),
                      renderDropdownHeader: (section) => (
                        <div className="px-2 py-1 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2 mb-1">
                          {editingSectionId === section.id ? (
                            <div className="flex items-center gap-1 flex-1 min-w-0">
                              <input
                                type="text"
                                value={sectionTitleInput}
                                onChange={(e) => setSectionTitleInput(e.target.value)}
                                autoFocus
                                onClick={(e) => e.stopPropagation()}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitSectionTitle(section);
                                  if (e.key === 'Escape') setEditingSectionId(null);
                                }}
                                className="flex-1 min-w-0 bg-zinc-50 dark:bg-zinc-800 border border-indigo-500 rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => commitSectionTitle(section)}
                                className="p-0.5 text-emerald-500 hover:text-emerald-400 cursor-pointer"
                              >
                                <Check size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSectionId(null)}
                                className="p-0.5 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 truncate">
                                {section.title}
                              </span>
                              <button
                                type="button"
                                onClick={() => startEditingSection(section)}
                                className="p-0.5 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-white transition-colors cursor-pointer"
                                title="Rename Category"
                              >
                                <Edit3 size={11} />
                              </button>
                            </div>
                          )}
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[9px] font-bold text-zinc-400 dark:text-zinc-600">
                              {section.items.length}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeSection(section.id)}
                              className="p-0.5 rounded text-zinc-400 hover:text-red-500 transition-colors cursor-pointer"
                              title="Delete Category"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                      ),
                      renderDropdownItemsWrapper: (section, content) => (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'copy';
                            if (dragOverSectionId !== section.id) {
                              setDragOverSectionId(section.id);
                            }
                          }}
                          onDragLeave={() => {
                            if (dragOverSectionId === section.id) setDragOverSectionId(null);
                          }}
                          onDrop={(e) => handleToolboxDropOnSection(section.id, e)}
                          className={cn(
                            'rounded-xl transition-colors',
                            dragOverSectionId === section.id &&
                              'bg-indigo-50/70 dark:bg-indigo-500/10 ring-1 ring-indigo-500/40'
                          )}
                        >
                          <SortableContext
                            items={section.items.map((i) => i.id)}
                            strategy={verticalListSortingStrategy}
                          >
                            {content}
                          </SortableContext>
                        </div>
                      ),
                      renderItemWrapper: (item, ctx, content) => (
                        <SortableStudioItemWrapper
                          item={item}
                          section={ctx.section}
                          itemIndex={ctx.itemIndex}
                          depth={ctx.depth}
                          parentId={ctx.parentId}
                          isSelected={ctx.isSelected}
                          onIndent={() => indentItem(ctx.section.id, ctx.itemIndex)}
                          onOutdent={() =>
                            ctx.parentId && outdentItem(ctx.section.id, ctx.parentId, item.id)
                          }
                          onToggleVisibility={() =>
                            updateItem(
                              ctx.section.id,
                              item.id,
                              { isVisible: item.isVisible === false ? true : false },
                              ctx.parentId
                            )
                          }
                          onRemove={() => removeItem(ctx.section.id, item.id, ctx.parentId)}
                        >
                          <div className={cn(brokenItemIds?.has(item.id) && 'ring-1 ring-amber-400/80 rounded-lg')}>
                            {content}
                          </div>
                        </SortableStudioItemWrapper>
                      ),
                      renderSectionEmpty: (section) => (
                        <div className="py-5 px-3 text-center border border-dashed border-zinc-200 dark:border-zinc-700/80 rounded-xl text-[11px] text-zinc-400">
                          Drop toolbox items into <span className="font-semibold text-zinc-600 dark:text-zinc-300">{section.title}</span>
                        </div>
                      ),
                      trailingSlot: (
                        <button
                          type="button"
                          onClick={addSection}
                          className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                        >
                          <FolderPlus size={12} />
                          <span>Category</span>
                        </button>
                      ),
                    }}
                  />
                </SortableContext>
              </div>

              {/* Faded Workspace Content Area fading into dotted canvas */}
              <FadedWorkspaceBody showBreadcrumbs={showBreadcrumbs} minHeightClass="min-h-[470px]" />
            </div>
          ) : (
            /* ============================================================ */
            /* SIDEBAR & SLIM RAIL LAYOUT                                   */
            /* ============================================================ */
            <div className="relative flex min-h-[540px]">
              {/* Left Rail Slot (reserves 256px for sidebar or 64px for slim) */}
              <div
                className={cn(
                  'shrink-0 relative',
                  layout === 'slim' ? 'w-[64px]' : 'w-[256px]'
                )}
              >
                {/* REAL <aside> Menu (100% opaque, crisp, exact PlatformShell styling) */}
                <aside
                  onMouseEnter={layout === 'slim' ? handleSlimMouseEnter : undefined}
                  onMouseLeave={layout === 'slim' ? handleSlimMouseLeave : undefined}
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    'top-0 bottom-0 left-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col transition-all duration-300 rounded-bl-2xl',
                    layout === 'slim' ? 'absolute' : 'relative h-full',
                    sidebarCollapsed ? 'w-[64px]' : 'w-[256px]',
                    isSlimOverlay
                      ? 'z-40 shadow-2xl shadow-black/15 dark:shadow-black/60'
                      : 'z-20'
                  )}
                >
                  <div
                    className={cn(
                      'flex-1 min-h-0 overflow-y-auto custom-scrollbar',
                      sidebarCollapsed ? 'p-2' : 'p-4'
                    )}
                  >
                    <SortableContext
                      items={sections.map((s) => s.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <WorkspaceSidebarMenu
                        sections={visibleSections}
                        collapsed={sidebarCollapsed}
                        isActive={(path) => Boolean(previewActivePath && path === previewActivePath)}
                        expandedItems={expandedItems}
                        onToggleExpand={toggleExpand}
                        collapsedSections={collapsedSections}
                        onToggleSectionCollapse={toggleSectionCollapse}
                        emptyState={
                          <div className="flex flex-col items-center justify-center py-10 px-3 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                            <Compass className="text-zinc-400 dark:text-zinc-600 mb-2" size={22} />
                            {!sidebarCollapsed && (
                              <>
                                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                  No categories yet
                                </p>
                                <p className="text-[10px] text-zinc-400 mt-0.5">
                                  Click &ldquo;Add Category&rdquo; above to begin.
                                </p>
                              </>
                            )}
                          </div>
                        }
                        studio={{
                          mode: canvasMode,
                          selectedItemId,
                          onSelectItem,
                          onPreviewItemClick: handlePreviewItemClick,
                          renderSectionWrapper: (section, _sIndex, content) => (
                            <SortableSidebarSectionWrapper
                              section={section}
                              isDragOver={dragOverSectionId === section.id}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'copy';
                                if (dragOverSectionId !== section.id) {
                                  setDragOverSectionId(section.id);
                                }
                              }}
                              onDragLeave={() => {
                                if (dragOverSectionId === section.id) setDragOverSectionId(null);
                              }}
                              onDrop={(e) => handleToolboxDropOnSection(section.id, e)}
                            >
                              {content}
                            </SortableSidebarSectionWrapper>
                          ),
                          renderSectionHeader: (section, _sIndex, defaultHeader) => (
                            <div className="group/sec-edit relative">
                              {editingSectionId === section.id ? (
                                <div className="flex items-center gap-1 px-1.5 py-0.5">
                                  <input
                                    type="text"
                                    value={sectionTitleInput}
                                    onChange={(e) => setSectionTitleInput(e.target.value)}
                                    autoFocus
                                    onClick={(e) => e.stopPropagation()}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitSectionTitle(section);
                                      if (e.key === 'Escape') setEditingSectionId(null);
                                    }}
                                    className="flex-1 min-w-0 bg-zinc-50 dark:bg-zinc-800 border border-indigo-500 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => commitSectionTitle(section)}
                                    className="p-0.5 text-emerald-500 hover:text-emerald-400 cursor-pointer"
                                  >
                                    <Check size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingSectionId(null)}
                                    className="p-0.5 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                                  >
                                    <X size={12} />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  {defaultHeader}
                                  <div className="absolute right-6 top-1/2 -translate-y-1/2 opacity-0 group-hover/sec-edit:opacity-100 transition-opacity flex items-center gap-0.5 bg-white/95 dark:bg-zinc-900/95 border border-zinc-200/80 dark:border-zinc-700/80 rounded-md px-0.5 py-0.5 shadow-xs">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        startEditingSection(section);
                                      }}
                                      className="p-0.5 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                                      title="Rename Category"
                                    >
                                      <Edit3 size={10} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        removeSection(section.id);
                                      }}
                                      className="p-0.5 rounded text-zinc-400 hover:text-red-500 cursor-pointer"
                                      title="Delete Category"
                                    >
                                      <Trash2 size={10} />
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          ),
                          renderSectionItemsWrapper: (section, content) => (
                            <SortableContext
                              items={section.items.map((i) => i.id)}
                              strategy={verticalListSortingStrategy}
                            >
                              {content}
                            </SortableContext>
                          ),
                          renderItemWrapper: (item, ctx, content) =>
                            sidebarCollapsed ? (
                              content
                            ) : (
                              <SortableStudioItemWrapper
                                item={item}
                                section={ctx.section}
                                itemIndex={ctx.itemIndex}
                                depth={ctx.depth}
                                parentId={ctx.parentId}
                                isSelected={ctx.isSelected}
                                onIndent={() => indentItem(ctx.section.id, ctx.itemIndex)}
                                onOutdent={() =>
                                  ctx.parentId &&
                                  outdentItem(ctx.section.id, ctx.parentId, item.id)
                                }
                                onToggleVisibility={() =>
                                  updateItem(
                                    ctx.section.id,
                                    item.id,
                                    { isVisible: item.isVisible === false ? true : false },
                                    ctx.parentId
                                  )
                                }
                                onRemove={() => removeItem(ctx.section.id, item.id, ctx.parentId)}
                              >
                                {content}
                              </SortableStudioItemWrapper>
                            ),
                          renderSectionEmpty: (section) =>
                            sidebarCollapsed ? null : (
                              <div className="py-3 px-2.5 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg text-[10px] text-zinc-400">
                                Drop items into <span className="font-semibold text-zinc-600 dark:text-zinc-300">{section.title}</span>
                              </div>
                            ),
                        }}
                      />
                    </SortableContext>
                  </div>

                  {/* Faded Sidebar Footer (mirrors PlatformShell's bottom bar proportions) */}
                  <div
                    className={cn(
                      'shrink-0 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-zinc-900 flex items-center w-full pointer-events-none select-none opacity-40 rounded-bl-2xl',
                      !sidebarCollapsed ? 'h-12' : 'h-auto py-2 px-1.5 flex-col gap-1.5'
                    )}
                  >
                    {!sidebarCollapsed ? (
                      <>
                        <div className="flex-1 flex items-center gap-2 px-4 text-zinc-500 text-xs font-medium">
                          <Settings size={14} />
                          <span>Settings</span>
                        </div>
                        <div className="h-full px-2.5 border-l border-zinc-200 dark:border-zinc-800 flex items-center text-zinc-400">
                          <SlidersHorizontal size={14} />
                        </div>
                        <div className="h-full px-2.5 border-l border-zinc-200 dark:border-zinc-800 flex items-center text-zinc-400">
                          <ChevronLeft size={15} />
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="p-1.5 text-zinc-400">
                          <Settings size={14} />
                        </div>
                        <div className="p-1.5 text-zinc-400">
                          <ChevronRight size={14} />
                        </div>
                      </>
                    )}
                  </div>
                </aside>
              </div>

              {/* Faded Workspace Content Area fading into dotted canvas */}
              <FadedWorkspaceBody showBreadcrumbs={showBreadcrumbs} minHeightClass="min-h-[540px]" />
            </div>
          )}
        </div>

        <DragOverlay>
          {activeDragItem && (
            <div className="px-3 py-2 bg-indigo-600 text-white rounded-xl shadow-2xl flex items-center gap-2 border border-indigo-400 opacity-95">
              <GripVertical size={13} />
              <span className="text-xs font-semibold">{activeDragItem.label}</span>
            </div>
          )}
          {activeDragSection && (
            <div className="px-3.5 py-2 bg-indigo-600 text-white rounded-xl shadow-2xl flex items-center gap-2 border border-indigo-400 opacity-95">
              <GripVertical size={14} />
              <span className="text-[11px] font-bold uppercase tracking-wider">
                {activeDragSection.title}
              </span>
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
};

/* ============================================================================
 * Faded Workspace Content Silhouette (clearly non-real, fades into dotted canvas)
 * ========================================================================== */
const FadedWorkspaceBody = ({
  showBreadcrumbs,
  minHeightClass,
}: {
  showBreadcrumbs: boolean;
  minHeightClass: string;
}) => {
  return (
    <div
      className={cn(
        'flex-1 p-6 pointer-events-none select-none opacity-45 [mask-image:linear-gradient(to_bottom,black_30%,transparent_98%)]',
        minHeightClass
      )}
    >
      {/* Optional Breadcrumbs Bar */}
      {showBreadcrumbs && (
        <div className="flex items-center gap-2 text-[11px] text-zinc-400 dark:text-zinc-500 mb-5 pb-3 border-b border-zinc-200/60 dark:border-zinc-800/60">
          <Home size={12} />
          <span>/</span>
          <span>Workspace</span>
          <span>/</span>
          <span className="font-semibold text-zinc-500 dark:text-zinc-400">Overview</span>
        </div>
      )}

      {/* Ghosted Page Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="space-y-2">
          <div className="w-40 h-4 rounded-md bg-zinc-300/70 dark:bg-zinc-700/60" />
          <div className="w-64 h-2.5 rounded bg-zinc-200/80 dark:bg-zinc-800/70" />
        </div>
        <div className="w-24 h-8 rounded-xl bg-zinc-200/80 dark:bg-zinc-800/70" />
      </div>

      {/* Ghosted KPI Cards */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-20 rounded-xl border border-zinc-200/70 dark:border-zinc-800/70 bg-white/50 dark:bg-zinc-900/40 p-3.5 space-y-2.5"
          >
            <div className="w-16 h-2 rounded bg-zinc-200/90 dark:bg-zinc-800" />
            <div className="w-12 h-4 rounded bg-zinc-300/80 dark:bg-zinc-700/70" />
          </div>
        ))}
      </div>

      {/* Ghosted Table Skeleton */}
      <div className="rounded-xl border border-zinc-200/70 dark:border-zinc-800/70 bg-white/40 dark:bg-zinc-900/30 p-4 space-y-3">
        <div className="flex items-center gap-4 pb-2 border-b border-zinc-200/60 dark:border-zinc-800/60">
          <div className="w-28 h-2.5 rounded bg-zinc-300/70 dark:bg-zinc-700/60" />
          <div className="w-20 h-2.5 rounded bg-zinc-200/80 dark:bg-zinc-800" />
          <div className="w-24 h-2.5 rounded bg-zinc-200/80 dark:bg-zinc-800 ml-auto" />
        </div>
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-4 py-1.5">
            <div className="w-6 h-6 rounded-lg bg-zinc-200/80 dark:bg-zinc-800/80" />
            <div className="w-40 h-2.5 rounded bg-zinc-200/80 dark:bg-zinc-800/80" />
            <div className="w-16 h-4 rounded-full bg-zinc-200/70 dark:bg-zinc-800/70 ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * Sortable Wrappers (zero visual noise at rest; controls appear on hover)
 * ========================================================================== */
const SortableSidebarSectionWrapper = ({
  section,
  isDragOver,
  onDragOver,
  onDragLeave,
  onDrop,
  children,
}: {
  section: MenuSection;
  isDragOver: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  children: ReactNode;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        'relative group/section-drag rounded-xl transition-colors',
        isDragOver && 'bg-indigo-50/70 dark:bg-indigo-500/10 ring-1 ring-indigo-500/40 p-1 -m-1'
      )}
    >
      {/* Subtle section drag grip on left edge on hover */}
      <div
        {...attributes}
        {...listeners}
        className="absolute -left-2.5 top-1 opacity-0 group-hover/section-drag:opacity-100 transition-opacity cursor-grab active:cursor-grabbing text-zinc-400 hover:text-indigo-500 p-0.5 rounded z-10"
        title="Drag Category to Reorder"
      >
        <GripVertical size={11} />
      </div>
      {children}
    </div>
  );
};

const SortableTopSectionTab = ({
  section,
  isDragOver,
  onDragOver,
  onDragLeave,
  onDrop,
  children,
}: {
  section: MenuSection;
  isDragOver: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  children: ReactNode;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        'relative h-full flex items-center group/top-tab rounded-xl transition-colors',
        isDragOver && 'ring-2 ring-indigo-500/50 bg-indigo-50/70 dark:bg-indigo-500/15'
      )}
    >
      <div
        {...attributes}
        {...listeners}
        className="opacity-0 group-hover/top-tab:opacity-100 transition-opacity cursor-grab active:cursor-grabbing text-zinc-400 hover:text-indigo-500 pl-0.5 -mr-1 z-10"
        title="Drag Category to Reorder"
      >
        <GripVertical size={11} />
      </div>
      {children}
    </div>
  );
};

const SortableStudioItemWrapper = ({
  item,
  itemIndex,
  depth,
  parentId,
  isSelected,
  onIndent,
  onOutdent,
  onToggleVisibility,
  onRemove,
  children,
}: {
  item: MenuItem;
  section: MenuSection;
  itemIndex: number;
  depth: number;
  parentId?: string;
  isSelected: boolean;
  onIndent: () => void;
  onOutdent: () => void;
  onToggleVisibility: () => void;
  onRemove: () => void;
  children: ReactNode;
}) => {
  const isNested = depth > 0;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: isNested,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="relative group/studio-item">
      {children}

      {/* Floating hover-only micro action pill (never alters real menu item layout) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'absolute right-1 top-1/2 -translate-y-1/2 z-20 flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-white/95 dark:bg-zinc-900/95 border border-zinc-200/90 dark:border-zinc-700/90 shadow-sm transition-opacity',
          isSelected
            ? 'opacity-100'
            : 'opacity-0 group-hover/studio-item:opacity-100 pointer-events-none group-hover/studio-item:pointer-events-auto'
        )}
      >
        {!isNested && (
          <div
            {...attributes}
            {...listeners}
            className="p-0.5 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-grab active:cursor-grabbing"
            title="Drag to reorder"
          >
            <GripVertical size={11} />
          </div>
        )}

        {!isNested && itemIndex > 0 && (
          <button
            type="button"
            onClick={onIndent}
            className="p-0.5 rounded text-zinc-400 hover:text-indigo-500 cursor-pointer"
            title="Nest under item above"
          >
            <CornerDownRight size={11} />
          </button>
        )}

        {isNested && parentId && (
          <button
            type="button"
            onClick={onOutdent}
            className="p-0.5 rounded text-zinc-400 hover:text-indigo-500 cursor-pointer"
            title="Move up a level"
          >
            <ChevronLeft size={11} />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleVisibility}
          className={cn(
            'p-0.5 rounded cursor-pointer',
            item.isVisible === false
              ? 'text-amber-500'
              : 'text-zinc-400 hover:text-zinc-800 dark:hover:text-white'
          )}
          title={item.isVisible === false ? 'Hidden (click to show)' : 'Visible (click to hide)'}
        >
          {item.isVisible === false ? <EyeOff size={11} /> : <Eye size={11} />}
        </button>

        <button
          type="button"
          onClick={onRemove}
          className="p-0.5 rounded text-zinc-400 hover:text-red-500 cursor-pointer"
          title="Remove item"
        >
          <Trash2 size={11} />
        </button>
      </div>
    </div>
  );
};
