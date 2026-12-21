export interface MenuItem {
  id: string;
  label: string;
  iconName: string;
  description?: string;
  to?: string;
  isVisible?: boolean;
  isSubtitle?: boolean;
  isCustom?: boolean;
  openInNewTab?: boolean;
  badge?: string;
  visibleToRoles?: string[];
  actionType?: 'route' | 'external' | 'form' | 'workflow';
  actionTargetId?: string;
  children?: MenuItem[];
  moduleId?: string;
  moduleIds?: string[];
  isUnifiedQueue?: boolean;
  queueConfig?: {
    conditions?: any;
    columns?: string[];
    defaultSort?: { key: string; direction: 'asc' | 'desc' };
    slaMinutes?: number;
    actions?: any[];
  };
}

export interface MenuSection {
  id: string;
  title: string;
  visibleToRoles?: string[];
  items: MenuItem[];
}

export interface MenuConfig {
  title?: string;
  sections: MenuSection[];
}

export interface SolutionMenuSummary {
  id: string;
  solutionId?: string;
  name: string;
  layoutStyle?: 'sidebar' | 'slim' | 'top';
  items?: any[];
  sections?: MenuSection[];
  updatedAt?: string;
}

export interface MenuAppProfile {
  id: string;
  name: string;
  description?: string;
  iconName?: string;
  color?: string;
  visibleToRoles?: string[];
  layoutStyle?: 'sidebar' | 'slim' | 'top';
  sections: MenuSection[];
}

export interface AdvancedMenuConfig {
  default: MenuConfig;
  roles: Record<string, MenuConfig>;
  teams: Record<string, MenuConfig>;
  positions: Record<string, MenuConfig>;
  users: Record<string, MenuConfig>;
  apps?: Record<string, MenuAppProfile>;
  solutionMenus?: SolutionMenuSummary[];
}
