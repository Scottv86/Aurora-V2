import { useState, useRef, useEffect, ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import * as LucideIcons from 'lucide-react';
import { ChevronDown, Box, SlidersHorizontal, LayoutDashboard, Settings, ExternalLink } from 'lucide-react';
import { cn } from '../../lib/utils';
import { MenuConfig, MenuItem, MenuSection } from '../../types/menu';

export interface TopMegaMenuStudioProps {
  mode: 'edit' | 'preview';
  selectedItemId?: string | null;
  activeSectionId?: string | null;
  onActiveSectionChange?: (sectionId: string | null) => void;
  onSelectItem?: (itemId: string | null) => void;
  onPreviewItemClick?: (item: MenuItem) => void;
  renderSectionTabWrapper?: (
    section: MenuSection,
    sectionIndex: number,
    isOpen: boolean,
    content: ReactNode
  ) => ReactNode;
  renderDropdownHeader?: (
    section: MenuSection,
    sectionIndex: number,
    defaultHeader: ReactNode
  ) => ReactNode;
  renderDropdownItemsWrapper?: (
    section: MenuSection,
    content: ReactNode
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
  renderSectionEmpty?: (section: MenuSection) => ReactNode;
  trailingSlot?: ReactNode;
}

interface TopMegaMenuProps {
  menuConfig: MenuConfig | null;
  isDeveloper: boolean;
  studio?: TopMegaMenuStudioProps;
}

export const TopMegaMenu = ({ menuConfig, isDeveloper, studio }: TopMegaMenuProps) => {
  const [internalActiveSection, setInternalActiveSection] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const isEditMode = studio?.mode === 'edit';
  const isPreviewMode = studio?.mode === 'preview';
  const isControlledSection = isEditMode && studio?.onActiveSectionChange !== undefined;
  const activeSection = isControlledSection ? (studio?.activeSectionId ?? null) : internalActiveSection;
  const setActiveSection = (id: string | null) => {
    if (isControlledSection) {
      studio?.onActiveSectionChange?.(id);
    } else {
      setInternalActiveSection(id);
    }
  };

  // Close dropdown on click outside (disabled in edit mode so user can inspect properties in right panel)
  useEffect(() => {
    if (isEditMode) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setInternalActiveSection(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isEditMode]);

  const sectionsToRender = isEditMode
    ? menuConfig?.sections || []
    : (menuConfig?.sections || []).filter((section) => {
        const visibleItems = section.items?.filter((i) => i.isVisible !== false) || [];
        return visibleItems.length > 0;
      });

  const isEmpty = sectionsToRender.length === 0;

  if (isEmpty && !isEditMode) {
    return (
      <div className="flex items-center justify-between w-full text-xs">
        <div className="flex items-center gap-2 text-zinc-500">
          <LayoutDashboard size={14} className="text-zinc-400 shrink-0" />
          {isDeveloper ? (
            <span>No top menu items configured. Design your layout in settings.</span>
          ) : (
            <span>Welcome to Aurora. No menu items configured. Please contact your administrator.</span>
          )}
        </div>
        {isDeveloper && !studio && (
          <NavLink
            to="/workspace/settings/navigation/builder"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-all shadow-sm shrink-0"
          >
            <Settings size={12} />
            <span>Configure Menu</span>
          </NavLink>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex items-center justify-between w-full h-full gap-4 relative">
      <nav className="flex items-center gap-1.5 h-full text-sm font-medium">
        {sectionsToRender.map((section, sectionIndex) => {
          const itemsToRender = isEditMode
            ? section.items || []
            : section.items?.filter((i) => i.isVisible !== false) || [];

          if (!isEditMode && itemsToRender.length === 0) return null;

          const hasDropdown = isEditMode || itemsToRender.length > 0;
          const isOpen = activeSection === section.id;

          const defaultDropdownHeader = (
            <div className="px-2 py-1 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between mb-1">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                {section.title}
              </span>
              <span className="text-[9px] font-bold text-zinc-400 dark:text-zinc-600">
                {itemsToRender.length} items
              </span>
            </div>
          );

          const dropdownItemsNode = (
            <div className="space-y-1 max-h-[65vh] overflow-y-auto custom-scrollbar pr-0.5">
              {itemsToRender.length === 0 && isEditMode && studio?.renderSectionEmpty
                ? studio.renderSectionEmpty(section)
                : itemsToRender.map((item, itemIndex) => (
                    <MegaMenuItemRenderer
                      key={item.id}
                      item={item}
                      section={section}
                      itemIndex={itemIndex}
                      onItemClick={() => {
                        if (isPreviewMode) {
                          studio?.onPreviewItemClick?.(item);
                          setActiveSection(null);
                        } else if (!studio) {
                          setActiveSection(null);
                        }
                      }}
                      studio={studio}
                    />
                  ))}
            </div>
          );

          const tabButton = (
            <button
              type="button"
              onClick={(e) => {
                if (isEditMode) e.stopPropagation();
                setActiveSection(isOpen ? null : section.id);
              }}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer select-none',
                isOpen
                  ? 'bg-zinc-100 dark:bg-zinc-800/90 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60'
              )}
            >
              <span>{section.title}</span>
              {hasDropdown && (
                <ChevronDown
                  size={12}
                  className={cn(
                    'transition-transform duration-200 text-zinc-400 shrink-0',
                    isOpen && 'rotate-180 text-indigo-500'
                  )}
                />
              )}
            </button>
          );

          const sectionTabAndDropdown = (
            <div
              key={section.id}
              className="relative h-full flex items-center"
              onMouseEnter={() => {
                if (!isEditMode) setActiveSection(section.id);
              }}
              onMouseLeave={() => {
                if (!isEditMode) setActiveSection(null);
              }}
            >
              {tabButton}

              {hasDropdown && isOpen && (
                <div
                  className="absolute left-0 top-full pt-1 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
                  onClick={(e) => {
                    if (isEditMode) e.stopPropagation();
                  }}
                >
                  <div className="w-[300px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl p-3 space-y-1.5">
                    {isEditMode && studio?.renderDropdownHeader
                      ? studio.renderDropdownHeader(section, sectionIndex, defaultDropdownHeader)
                      : defaultDropdownHeader}
                    {isEditMode && studio?.renderDropdownItemsWrapper
                      ? studio.renderDropdownItemsWrapper(section, dropdownItemsNode)
                      : dropdownItemsNode}
                  </div>
                </div>
              )}
            </div>
          );

          if (isEditMode && studio?.renderSectionTabWrapper) {
            return (
              <div key={section.id} className="h-full flex items-center">
                {studio.renderSectionTabWrapper(section, sectionIndex, isOpen, sectionTabAndDropdown)}
              </div>
            );
          }

          return sectionTabAndDropdown;
        })}

        {isEditMode && studio?.trailingSlot}
      </nav>
      {isDeveloper && !studio && (
        <NavLink
          to="/workspace/settings/navigation/builder"
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 border border-transparent hover:border-zinc-200/80 dark:hover:border-zinc-700/80 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 text-xs font-medium transition-colors shrink-0 group select-none"
          title="Configure Navigation Menu"
        >
          <SlidersHorizontal
            size={13}
            className="text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors shrink-0"
          />
          <span>Configure menu</span>
        </NavLink>
      )}
    </div>
  );
};

const MegaMenuItemRenderer = ({
  item,
  section,
  itemIndex,
  depth = 0,
  parentId,
  onItemClick,
  studio,
}: {
  item: MenuItem;
  section: MenuSection;
  itemIndex: number;
  depth?: number;
  parentId?: string;
  onItemClick?: () => void;
  studio?: TopMegaMenuStudioProps;
}) => {
  const IconComponent = (LucideIcons as any)[item.iconName] || Box;
  const isEditMode = studio?.mode === 'edit';
  const isPreviewMode = studio?.mode === 'preview';
  const isSelected = Boolean(isEditMode && studio?.selectedItemId === item.id);
  const isHidden = item.isVisible === false;

  // If item is a subtitle (section divider/header)
  if ((item as any).isSubtitle) {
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
          'text-[10px] font-extrabold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest px-3 pt-2 pb-1',
          depth > 0 && 'pl-8',
          isEditMode && 'cursor-pointer rounded-lg hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 transition-colors',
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

  const childrenToRender = isEditMode
    ? item.children || []
    : (item.children || []).filter((child) => child.isVisible !== false);
  const hasChildren = childrenToRender.length > 0;

  const rowInner = studio ? (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isEditMode) {
          studio.onSelectItem?.(item.id);
        } else if (isPreviewMode) {
          onItemClick?.();
        }
      }}
      className={cn(
        'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all duration-150 group cursor-pointer',
        depth > 0 ? 'pl-8' : '',
        isSelected
          ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold ring-1 ring-indigo-500/60'
          : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70',
        isHidden && 'opacity-45 grayscale'
      )}
    >
      <div
        className={cn(
          'p-1 rounded-lg transition-colors shrink-0',
          isSelected
            ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400'
            : 'bg-zinc-100/70 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 group-hover:text-indigo-500 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-500/20'
        )}
      >
        <IconComponent size={13} />
      </div>
      <span className="truncate flex-1 text-left">{item.label}</span>
      {item.badge && (
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20">
          {item.badge}
        </span>
      )}
      {(item.openInNewTab || (item.to && /^https?:\/\//i.test(item.to))) && (
        <ExternalLink size={11} className="text-zinc-400 shrink-0" />
      )}
    </button>
  ) : item.to && (item.openInNewTab || /^https?:\/\//i.test(item.to) || /^mailto:/i.test(item.to)) ? (
    <a
      href={item.to}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => onItemClick?.()}
      className={cn(
        'flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all duration-150 group',
        depth > 0 ? 'pl-8' : '',
        'text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70'
      )}
    >
      <div className="p-1 rounded-lg bg-zinc-100/70 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 group-hover:text-indigo-500 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-500/20 transition-colors shrink-0">
        <IconComponent size={13} />
      </div>
      <span className="truncate flex-1 text-left">{item.label}</span>
      {item.badge && (
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20">
          {item.badge}
        </span>
      )}
      <ExternalLink size={11} className="text-zinc-400 shrink-0" />
    </a>
  ) : (
    <NavLink
      to={item.to || '#'}
      onClick={(e) => {
        if (!item.to) {
          e.preventDefault();
        } else if (onItemClick) {
          onItemClick();
        }
      }}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all duration-150 group',
          depth > 0 ? 'pl-8' : '',
          isActive
            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold'
            : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70'
        )
      }
    >
      <div className="p-1 rounded-lg bg-zinc-100/70 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 group-hover:text-indigo-500 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-500/20 transition-colors shrink-0">
        <IconComponent size={13} />
      </div>
      <span className="truncate flex-1 text-left">{item.label}</span>
      {item.badge && (
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20">
          {item.badge}
        </span>
      )}
    </NavLink>
  );

  const wrappedRow =
    isEditMode && studio?.renderItemWrapper
      ? studio.renderItemWrapper(
          item,
          { section, itemIndex, depth, parentId, isSelected },
          rowInner
        )
      : rowInner;

  return (
    <div className="space-y-1">
      {wrappedRow}

      {hasChildren && (
        <div className="space-y-0.5 pl-2 border-l border-zinc-200/60 dark:border-zinc-800/60 ml-3">
          {childrenToRender.map((child: MenuItem, childIndex: number) => (
            <MegaMenuItemRenderer
              key={child.id}
              item={child}
              section={section}
              itemIndex={childIndex}
              depth={depth + 1}
              parentId={item.id}
              onItemClick={onItemClick}
              studio={studio}
            />
          ))}
        </div>
      )}
    </div>
  );
};
