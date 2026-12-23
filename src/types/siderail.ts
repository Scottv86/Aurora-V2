export type BuiltInSiderailTabId = 'overview' | 'workflow' | 'activity' | 'notes' | 'files' | 'tasks' | 'time';
export type SiderailTabId = BuiltInSiderailTabId | string;

export type SiderailCardType =
  | 'quick_actions'
  | 'identity'
  | 'workflow_status'
  | 'people'
  | 'dates_audit'
  | 'pinned_fields'
  | 'field_group'
  | 'party_card'
  | 'sla_card'
  | 'ai_summary';

export interface SiderailVisibilityCondition {
  fieldId: string;
  operator: 'equals' | 'not_equals' | 'is_not_empty' | 'is_empty' | 'contains';
  value?: string;
}

export interface SiderailCustomAction {
  id: string;
  label: string;
  iconName?: string;
  automationId?: string;
  variant?: 'default' | 'primary' | 'danger';
  confirmBeforeRun?: boolean;
  confirmMessage?: string;
}

export const BUILT_IN_QUICK_ACTIONS: Array<{ id: string; label: string; iconName: string }> = [
  { id: 'star', label: 'Star / Favourite', iconName: 'Star' },
  { id: 'duplicate', label: 'Duplicate Record', iconName: 'CopyPlus' },
  { id: 'exportPdf', label: 'Export PDF', iconName: 'FileText' },
  { id: 'share', label: 'Share Record', iconName: 'Share2' },
  { id: 'copyLink', label: 'Copy Record Link', iconName: 'Link2' },
  { id: 'delete', label: 'Move to Recycling Bin', iconName: 'Trash2' },
];

export const SIDERAIL_ACTION_ICONS = [
  'Zap', 'Send', 'Mail', 'Sparkles', 'CheckCircle2', 'ShieldAlert', 'FileText', 'Bell', 'RefreshCw', 'Play', 'ArrowUpRight', 'Download',
];

export interface SiderailCardConfig {
  id: string;
  type: SiderailCardType;
  label: string;
  visible: boolean;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  /** For 'field_group' cards */
  fieldIds?: string[];
  allowInlineEdit?: boolean;
  /** For 'party_card' */
  partyFieldId?: string;
  /** For 'sla_card' */
  slaFieldId?: string;
  /** For 'quick_actions' */
  actionOrder?: string[];
  customActions?: SiderailCustomAction[];
  /** Conditional visibility */
  visibilityCondition?: SiderailVisibilityCondition | null;
}

export interface SiderailTabConfig {
  id: SiderailTabId;
  label: string;
  iconName?: string;
  isCustom?: boolean;
  enabled: boolean;
  allowedRoles?: string[];
  visibilityCondition?: SiderailVisibilityCondition | null;
  /** Cards rendered inside this tab (for 'overview' and any custom tab) */
  cards?: SiderailCardConfig[];
}

export interface ContextRailConfig {
  enabled: boolean;
  defaultCollapsed: boolean;
  defaultTab: SiderailTabId;
  enabledTabs: string[];
  enabledActions?: string[];
  pinnedFieldIds: string[];
  overviewActions?: Record<string, boolean>;
  /** Enterprise ordered tab definitions (built-in + custom tabs) */
  tabs?: SiderailTabConfig[];
  /** Enterprise ordered Overview cards (also mirrored on the 'overview' tab) */
  overviewCards?: SiderailCardConfig[];
}

export const DEFAULT_OVERVIEW_CARDS: SiderailCardConfig[] = [
  { id: 'card_quick_actions', type: 'quick_actions', label: 'Quick Actions', visible: true },
  { id: 'card_identity', type: 'identity', label: 'Record Key & Module', visible: true },
  { id: 'card_workflow_status', type: 'workflow_status', label: 'Workflow Status', visible: true },
  { id: 'card_people', type: 'people', label: 'People', visible: true, collapsible: true },
  { id: 'card_dates_audit', type: 'dates_audit', label: 'Dates & Audit', visible: true, collapsible: true },
  { id: 'card_pinned_fields', type: 'pinned_fields', label: 'Pinned Fields', visible: true, collapsible: true },
];

export const DEFAULT_RAIL_TABS: SiderailTabConfig[] = [
  { id: 'overview', label: 'Overview', iconName: 'SlidersHorizontal', enabled: true },
  { id: 'workflow', label: 'Workflow', iconName: 'GitFork', enabled: true },
  { id: 'activity', label: 'Activity', iconName: 'History', enabled: true },
  { id: 'notes', label: 'Notes', iconName: 'StickyNote', enabled: true },
  { id: 'files', label: 'Files', iconName: 'Files', enabled: true },
  { id: 'tasks', label: 'Tasks', iconName: 'Calendar', enabled: true },
  { id: 'time', label: 'Time & Billing', iconName: 'DollarSign', enabled: true },
];

export const ADDABLE_SIDERAIL_CARD_TYPES: Array<{
  type: SiderailCardType;
  label: string;
  description: string;
}> = [
  { type: 'field_group', label: 'Custom Field Group', description: 'Group selected module fields under a custom heading' },
  { type: 'party_card', label: 'Contact / Party Card', description: 'Show linked People & Organisations profile details' },
  { type: 'sla_card', label: 'SLA / Due Date', description: 'Live deadline countdown and breach indicator' },
  { type: 'ai_summary', label: 'AI Record Summary', description: 'One-click executive summary of this record' },
  { type: 'quick_actions', label: 'Quick Actions Bar', description: 'Action buttons and custom automation triggers' },
];

export const SIDERAIL_TAB_ICONS = [
  'SlidersHorizontal', 'LayoutGrid', 'Sparkles', 'Bookmark', 'FileText', 'Users', 'Building2',
  'ShieldCheck', 'Clock', 'CheckSquare', 'DollarSign', 'BarChart3', 'Link2', 'Tag', 'Zap', 'Info', 'Briefcase', 'Star',
];

export function evaluateSiderailCondition(
  cond: SiderailVisibilityCondition | null | undefined,
  recordData: Record<string, any> | undefined
): boolean {
  if (!cond || !cond.fieldId) return true;
  const raw = recordData?.[cond.fieldId];
  const valStr = raw === null || raw === undefined ? '' : String(raw).trim();
  const targetStr = String(cond.value ?? '').trim();
  switch (cond.operator) {
    case 'is_not_empty':
      return valStr.length > 0;
    case 'is_empty':
      return valStr.length === 0;
    case 'equals':
      return valStr.toLowerCase() === targetStr.toLowerCase();
    case 'not_equals':
      return valStr.toLowerCase() !== targetStr.toLowerCase();
    case 'contains':
      return valStr.toLowerCase().includes(targetStr.toLowerCase());
    default:
      return true;
  }
}

export function normalizeContextRailConfig(raw: any): ContextRailConfig {
  const base = raw && typeof raw === 'object' ? raw : {};
  const enabledTabs: string[] =
    Array.isArray(base.enabledTabs) && base.enabledTabs.length > 0
      ? base.enabledTabs
      : ['overview', 'workflow', 'activity', 'notes', 'files', 'tasks', 'time'];

  const overviewCards: SiderailCardConfig[] =
    Array.isArray(base.overviewCards) && base.overviewCards.length > 0
      ? base.overviewCards
      : DEFAULT_OVERVIEW_CARDS.map((c) => ({ ...c }));

  let tabs: SiderailTabConfig[];
  if (Array.isArray(base.tabs) && base.tabs.length > 0) {
    tabs = base.tabs.map((t: any) => ({
      ...t,
      enabled: t.id === 'overview' ? true : t.enabled !== false,
    }));
  } else {
    tabs = DEFAULT_RAIL_TABS.map((t) => ({
      ...t,
      enabled: t.id === 'overview' ? true : enabledTabs.includes(t.id),
    }));
  }

  return {
    enabled: base.enabled !== false,
    defaultCollapsed: Boolean(base.defaultCollapsed),
    defaultTab: base.defaultTab || 'overview',
    enabledTabs: tabs.filter((t) => t.enabled).map((t) => t.id),
    enabledActions: Array.isArray(base.enabledActions)
      ? base.enabledActions
      : BUILT_IN_QUICK_ACTIONS.map((a) => a.id),
    pinnedFieldIds: Array.isArray(base.pinnedFieldIds) ? base.pinnedFieldIds : [],
    overviewActions: base.overviewActions || {},
    tabs,
    overviewCards,
  };
}
