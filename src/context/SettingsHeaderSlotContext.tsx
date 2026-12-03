import { createContext, useContext } from 'react';

interface SettingsHeaderSlotContextValue {
  /** DOM element inside PlatformShell's sticky breadcrumb bar where Settings page actions portal into. */
  actionsSlot: HTMLDivElement | null;
  /** True when PlatformShell is rendering the unified Settings breadcrumb+actions bar (so PageHeader collapses). */
  isSettingsHeaderMerged: boolean;
}

export const SettingsHeaderSlotContext = createContext<SettingsHeaderSlotContextValue>({
  actionsSlot: null,
  isSettingsHeaderMerged: false,
});

export const useSettingsHeaderSlot = () => useContext(SettingsHeaderSlotContext);
