import type { ComponentType } from 'react';

import {
  AnnouncementsTabIcon,
  AttendanceTabIcon,
  CalendarTabIcon,
  ChatTabIcon,
  HomeTabIcon,
  LeaveTabIcon,
  MarksTabIcon,
  SettingsTabIcon,
} from '../components/TabIcons';

/** Teacher bottom-nav order — first items get priority on narrow screens. */
export const TEACHER_NAV_ORDER = [
  'dashboard',
  'attendance',
  'chat',
  'calendar',
  'announcements',
  'marks',
  'leave',
] as const;

export type TeacherPrimaryNavId = (typeof TEACHER_NAV_ORDER)[number];
export type TeacherNavId = TeacherPrimaryNavId | 'settings';

type TabIconProps = { color: string; size?: number };

export type TeacherNavItem = {
  id: TeacherNavId;
  labelKey: string;
  Icon: ComponentType<TabIconProps>;
};

export const TEACHER_NAV_ITEMS: Record<TeacherNavId, TeacherNavItem> = {
  dashboard: { id: 'dashboard', labelKey: 'teacher.tab.dashboard', Icon: HomeTabIcon },
  attendance: {
    id: 'attendance',
    labelKey: 'teacher.tab.attendance',
    Icon: AttendanceTabIcon,
  },
  chat: { id: 'chat', labelKey: 'teacher.tab.chat', Icon: ChatTabIcon },
  calendar: { id: 'calendar', labelKey: 'teacher.tab.calendar', Icon: CalendarTabIcon },
  announcements: {
    id: 'announcements',
    labelKey: 'teacher.tab.announcements',
    Icon: AnnouncementsTabIcon,
  },
  marks: { id: 'marks', labelKey: 'teacher.tab.marks', Icon: MarksTabIcon },
  leave: { id: 'leave', labelKey: 'teacher.tab.leave', Icon: LeaveTabIcon },
  settings: { id: 'settings', labelKey: 'teacher.tab.settings', Icon: SettingsTabIcon },
};

/** ponytail: same slot math as parentNav — shared dock width budget. */
const TAB_MIN_WIDTH = 58;
const BAR_HORIZONTAL_PAD = 16;

export type TeacherNavSplit = {
  visible: TeacherNavId[];
  overflow: TeacherNavId[];
};

export function splitTeacherNav(width: number): TeacherNavSplit {
  const maxSlots = Math.floor((width - BAR_HORIZONTAL_PAD * 2) / TAB_MIN_WIDTH);
  const primary = TEACHER_NAV_ORDER as readonly TeacherPrimaryNavId[];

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

export function isTeacherNavOverflowed(active: TeacherNavId, overflow: TeacherNavId[]) {
  return overflow.includes(active);
}
