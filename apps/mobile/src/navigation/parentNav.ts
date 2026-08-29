import type { ComponentType } from 'react';

import {
  AnnouncementsTabIcon,
  AttendanceTabIcon,
  CalendarTabIcon,
  ChatTabIcon,
  FeesTabIcon,
  HomeTabIcon,
  LeaveTabIcon,
  MarksTabIcon,
  ServicesTabIcon,
  SettingsTabIcon,
} from '../components/TabIcons';

/** Parent bottom-nav order — first items get priority on narrow screens. */
export const PARENT_NAV_ORDER = [
  'home',
  'chat',
  'calendar',
  'services',
  'attendance',
  'announcements',
  'marks',
  'leave',
  'fees',
] as const;

export type ParentPrimaryNavId = (typeof PARENT_NAV_ORDER)[number];
export type ParentNavId = ParentPrimaryNavId | 'settings';

type TabIconProps = { color: string; size?: number };

export type ParentNavItem = {
  id: ParentNavId;
  labelKey: string;
  Icon: ComponentType<TabIconProps>;
};

export const PARENT_NAV_ITEMS: Record<ParentNavId, ParentNavItem> = {
  home: { id: 'home', labelKey: 'parent.tab.home', Icon: HomeTabIcon },
  chat: { id: 'chat', labelKey: 'parent.tab.chat', Icon: ChatTabIcon },
  calendar: { id: 'calendar', labelKey: 'parent.tab.calendar', Icon: CalendarTabIcon },
  services: { id: 'services', labelKey: 'parent.tab.services', Icon: ServicesTabIcon },
  attendance: { id: 'attendance', labelKey: 'parent.tab.attendance', Icon: AttendanceTabIcon },
  announcements: {
    id: 'announcements',
    labelKey: 'parent.tab.announcements',
    Icon: AnnouncementsTabIcon,
  },
  marks: { id: 'marks', labelKey: 'parent.tab.marks', Icon: MarksTabIcon },
  leave: { id: 'leave', labelKey: 'parent.tab.leave', Icon: LeaveTabIcon },
  fees: { id: 'fees', labelKey: 'parent.tab.fees', Icon: FeesTabIcon },
  settings: { id: 'settings', labelKey: 'parent.tab.settings', Icon: SettingsTabIcon },
};

/** ponytail: 58 fits four primary tabs (incl. services) on ~390px phones; raise if labels clip. */
const TAB_MIN_WIDTH = 58;
const BAR_HORIZONTAL_PAD = 16;

export type ParentNavSplit = {
  visible: ParentNavId[];
  overflow: ParentNavId[];
};

/** How many primary tabs fit, reserving one slot for overflow when needed. */
export function splitParentNav(width: number): ParentNavSplit {
  const maxSlots = Math.floor((width - BAR_HORIZONTAL_PAD * 2) / TAB_MIN_WIDTH);
  const primary = PARENT_NAV_ORDER as readonly ParentPrimaryNavId[];

  if (primary.length + 1 <= maxSlots) {
    return {
      visible: [...primary, 'settings'],
      overflow: [],
    };
  }

  const visibleCount = Math.max(2, maxSlots - 1);
  return {
    visible: [...primary.slice(0, visibleCount)],
    overflow: [...primary.slice(visibleCount), 'settings'],
  };
}

export function isParentNavOverflowed(active: ParentNavId, overflow: ParentNavId[]) {
  return overflow.includes(active);
}
