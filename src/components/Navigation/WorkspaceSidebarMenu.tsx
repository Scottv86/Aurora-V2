import { ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { cn } from '../../lib/utils';
import { MenuItem, MenuSection } from '../../types/menu';
import { SidebarItem } from './SidebarItem';

export interface WorkspaceSidebarStudioProps {
  mode: 'edit' | 'preview';
  selectedItemId?: string | null;
  onSelectItem?: (itemId: string | null) => void;
  onPreviewItemClick?: (item: MenuItem) => void;
  renderSectionWrapper?: (
    section: MenuSection,
    sectionIndex: number,
    content: ReactNode
  ) => ReactNode;
  renderSectionHeader?: (
    section: MenuSection,
    sectionIndex: number,
    defaultHeader: ReactNode
  ) => ReactNode;
  renderItemWrapper?: (
    item: MenuItem,
    ctx: {
      section: MenuSection;
      itemIndex: number;
      depth: number;
      parentId?: string;
      isSelected: boolean;
    },
    content: ReactNode
  ) => ReactNode;
  renderSectionItemsWrapper?: (
    section: MenuSection,
    content: ReactNode
  ) => ReactNode;
  renderSectionEmpty?: (section: MenuSection) => ReactNode;
}

interface WorkspaceSidebarMenuProps {
  sections: MenuSection[];
  collapsed: boolean;
  isActive: (path: string) => boolean;
  expandedItems: Record<string, boolean>;
  onToggleExpand: (id: string) => void;
  collapsedSections: Record<string, boolean>;
  onToggleSectionCollapse: (id: string) => void;
  emptyState?: ReactNode;
  studio?: WorkspaceSidebarStudioProps;
}

const SidebarItemRenderer = ({
  item,
  section,
  itemIndex,
  collapsed,
  active,
  expandedItems,
  onToggleExpand,
  isActive,
  depth = 0,
  parentId,
  studio,
}: {
  item: MenuItem;
  section: MenuSection;
  itemIndex: number;
  collapsed: boolean;
  active: boolean;
  expandedItems: Record<string, boolean>;
  onToggleExpand: (id: string) => void;
  isActive: (path: string) => boolean;
  depth?: number;
  parentId?: string;
  studio?: WorkspaceSidebarStudioProps;
}) => {
  const IconComponent = (LucideIcons as any)[item.iconName] || LucideIcons.Box;
  const isEditMode = studio?.mode === 'edit';
  const isPreviewMode = studio?.mode === 'preview';
  const isSelected = Boolean(isEditMode && studio?.selectedItemId === item.id);
  const isHidden = item.isVisible === false;

  // Subtitle styling in sidebar
  if ((item as any).isSubtitle) {
    if (collapsed) {
      return null;
    }
    const subtitleNode = (
      <div
        onClick={
          isEditMode
            ? (e) => {
                e.stopPropagation();
                studio?.onSelectItem?.(item.id);
              }
            : undefined
        }
        className={cn(
          'text-[10px] font-extrabold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest px-3 pt-4 pb-1 select-none',
          depth > 0 ? 'pl-9' : '',
          isEditMode && 'cursor-pointer rounded-lg transition-colors hover:bg-zinc-100/80 dark:hover:bg-white/5',
          isSelected && 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 ring-1 ring-indigo-500/50',
          isHidden && 'opacity-45'
        )}
      >
        {item.label}
      </div>
    );

    if (isEditMode && studio?.renderItemWrapper) {
      return (
        <>
          {studio.renderItemWrapper(
            item,
            { section, itemIndex, depth, parentId, isSelected },
            subtitleNode
          )}
        </>
      );
    }

    return subtitleNode;
  }

  const { inboxUnreadCount } = usePlatform();
  const visibleChildren = isEditMode
    ? item.children || []
    : (item.children || []).filter((child) => child.isVisible !== false);
  const hasChildren = visibleChildren.length > 0;
  const isInboxItem =
    item.to?.includes('/apps/inbox') ||
    item.to?.includes('/inbox') ||
    item.id === 'inbox' ||
    item.label?.toLowerCase() === 'inbox';
  const displayBadge =
    isInboxItem && inboxUnreadCount > 0 ? `${inboxUnreadCount}` : (item as any).badge;

  const isExpanded = isEditMode
    ? expandedItems[item.id] !== false
    : Boolean(expandedItems[item.id]);

  const itemRow = (
    <div className="flex items-center gap-1">
      <div className="flex-1 min-w-0">
        <SidebarItem
          itemId={item.id}
          icon={IconComponent}
          label={item.label}
          to={studio ? undefined : item.to}
          openInNewTab={item.openInNewTab}
          badge={displayBadge}
          active={isEditMode ? isSelected : active}
          collapsed={collapsed}
          className={cn(
            isHidden && 'opacity-45 grayscale',
            isSelected && 'ring-1 ring-indigo-500/60 bg-indigo-50/80 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
          )}
          nested={depth > 0}
          hasChildren={hasChildren}
          isExpanded={isExpanded}
          onToggleExpand={() => onToggleExpand(item.id)}
          onClick={
            isEditMode
              ? () => studio?.onSelectItem?.(item.id)
              : isPreviewMode
                ? () => studio?.onPreviewItemClick?.(item)
                : undefined
          }
          disableTooltip
          disablePrefetch={Boolean(studio)}
        />
      </div>
    </div>
  );

  const wrappedRow =
    isEditMode && studio?.renderItemWrapper
      ? studio.renderItemWrapper(
          item,
          { section, itemIndex, depth, parentId, isSelected },
          itemRow
        )
      : itemRow;

  return (
    <div className="relative space-y-0.5">
      {wrappedRow}

      {hasChildren && isExpanded && !collapsed && (
        <div className="space-y-0.5 mt-0.5">
          {visibleChildren.map((child, childIndex) => (
            <SidebarItemRenderer
              key={child.id}
              item={child}
              section={section}
              itemIndex={childIndex}
              collapsed={collapsed}
              active={child.to ? isActive(child.to) : false}
              expandedItems={expandedItems}
              onToggleExpand={onToggleExpand}
              isActive={isActive}
              depth={depth + 1}
              parentId={item.id}
              studio={studio}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const SidebarSectionRenderer = ({
  section,
  sectionIndex,
  collapsed,
  isActive,
  expandedItems,
  onToggleExpand,
  isSectionCollapsed,
  onToggleSectionCollapse,
  studio,
}: {
  section: MenuSection;
  sectionIndex: number;
  collapsed: boolean;
  isActive: (path: string) => boolean;
  expandedItems: Record<string, boolean>;
  onToggleExpand: (id: string) => void;
  isSectionCollapsed: boolean;
  onToggleSectionCollapse: (id: string) => void;
  studio?: WorkspaceSidebarStudioProps;
}) => {
  const isEditMode = studio?.mode === 'edit';
  const itemsToRender = isEditMode
    ? section.items || []
    : section.items?.filter((item) => item.isVisible !== false) || [];

  if (!isEditMode && itemsToRender.length === 0) return null;
  const sectionKey = section.id || section.title;

  const defaultHeader = (
    <div className="flex items-center group/section">
      <button
        type="button"
        onClick={() => onToggleSectionCollapse(sectionKey)}
        className="flex items-center justify-between w-full px-2.5 py-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition-colors group/header select-none text-left cursor-pointer"
      >
        <span className="text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider group-hover/header:text-zinc-600 dark:group-hover/header:text-zinc-300 transition-colors truncate">
          {section.title}
        </span>
        <ChevronDown
          size={12}
          className={cn(
            'text-zinc-400 dark:text-zinc-500 group-hover/header:text-zinc-600 dark:group-hover/header:text-zinc-300 transition-transform duration-200 shrink-0',
            isSectionCollapsed ? '-rotate-90' : 'rotate-0'
          )}
        />
      </button>
    </div>
  );

  const itemsList = (
    <>
      {itemsToRender.length === 0 && isEditMode && studio?.renderSectionEmpty
        ? studio.renderSectionEmpty(section)
        : itemsToRender.map((item, itemIndex) => (
            <SidebarItemRenderer
              key={item.id}
              item={item}
              section={section}
              itemIndex={itemIndex}
              collapsed={collapsed}
              active={item.to ? isActive(item.to) : false}
              expandedItems={expandedItems}
              onToggleExpand={onToggleExpand}
              isActive={isActive}
              depth={0}
              studio={studio}
            />
          ))}
    </>
  );

  const sectionContent = (
    <div className={cn('space-y-0.5', collapsed && 'space-y-0')}>
      {!collapsed &&
        (isEditMode && studio?.renderSectionHeader
          ? studio.renderSectionHeader(section, sectionIndex, defaultHeader)
          : defaultHeader)}

      <AnimatePresence initial={false}>
        {(!isSectionCollapsed || collapsed) && (
          <motion.nav
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className={cn('space-y-0.5', !collapsed && !isEditMode && 'overflow-hidden')}
          >
            {isEditMode && studio?.renderSectionItemsWrapper
              ? studio.renderSectionItemsWrapper(section, itemsList)
              : itemsList}
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );

  if (isEditMode && studio?.renderSectionWrapper) {
    return <>{studio.renderSectionWrapper(section, sectionIndex, sectionContent)}</>;
  }

  return sectionContent;
};

export const WorkspaceSidebarMenu = ({
  sections,
  collapsed,
  isActive,
  expandedItems,
  onToggleExpand,
  collapsedSections,
  onToggleSectionCollapse,
  emptyState,
  studio,
}: WorkspaceSidebarMenuProps) => {
  return (
    <div className={cn(collapsed ? 'space-y-0.5' : 'space-y-3.5')}>
      {sections.map((section, sectionIndex) => (
        <SidebarSectionRenderer
          key={section.id}
          section={section}
          sectionIndex={sectionIndex}
          collapsed={collapsed}
          isActive={isActive}
          expandedItems={expandedItems}
          onToggleExpand={onToggleExpand}
          isSectionCollapsed={!!collapsedSections[section.id || section.title]}
          onToggleSectionCollapse={onToggleSectionCollapse}
          studio={studio}
        />
      ))}

      {sections.length === 0 && emptyState}
    </div>
  );
};
