import type { ComponentType } from 'react';

import {
  AiTabIcon,
  AnnouncementsTabIcon,
  AttendanceTabIcon,
  BusTabIcon,
  CalendarTabIcon,
  ChatTabIcon,
  CoverTabIcon,
  DiaryTabIcon,
  DocumentsTabIcon,
  FeesTabIcon,
  HealthTabIcon,
  HomeTabIcon,
  HomeworkTabIcon,
  LeaveTabIcon,
  MarksTabIcon,
  MeetingsTabIcon,
  ServicesTabIcon,
  SettingsTabIcon,
  TimetableTabIcon,
} from '../ui/icons/TabIcons';
import type { ParentTabParamList, TeacherTabParamList } from './types';

export type TabIcon = ComponentType<{ color: string; size?: number }>;

export type TabItem<Route extends string = string> = {
  route: Route;
  labelKey: string;
  Icon: TabIcon;
  /** Listed in the dock but not yet built — tapping shows a notice instead of navigating. */
  comingSoon?: boolean;
};

/** Order is priority: leading items stay in the dock on narrow phones, the rest go to overflow. */
export const PARENT_TABS: readonly TabItem<keyof ParentTabParamList>[] = [
  { route: 'Home', labelKey: 'parent.tab.home', Icon: HomeTabIcon },
  { route: 'Inbox', labelKey: 'parent.inbox.title', Icon: AnnouncementsTabIcon },
  { route: 'Chat', labelKey: 'parent.tab.chat', Icon: ChatTabIcon },
  { route: 'Calendar', labelKey: 'parent.tab.calendar', Icon: CalendarTabIcon },
  { route: 'Services', labelKey: 'parent.tab.services', Icon: ServicesTabIcon },
  { route: 'Attendance', labelKey: 'parent.tab.attendance', Icon: AttendanceTabIcon },
  { route: 'Timetable', labelKey: 'timetable.title', Icon: TimetableTabIcon },
  { route: 'Diary', labelKey: 'diary.title', Icon: DiaryTabIcon },
  { route: 'Homework', labelKey: 'parent.tab.homework', Icon: HomeworkTabIcon },
  { route: 'Meetings', labelKey: 'meetings.tab', Icon: MeetingsTabIcon },
  { route: 'Marks', labelKey: 'parent.tab.marks', Icon: MarksTabIcon },
  { route: 'Leave', labelKey: 'parent.tab.leave', Icon: LeaveTabIcon },
  { route: 'Health', labelKey: 'health.tab', Icon: HealthTabIcon },
  { route: 'Documents', labelKey: 'parent.documents.title', Icon: DocumentsTabIcon },
  { route: 'Fees', labelKey: 'parent.tab.fees', Icon: FeesTabIcon },
  { route: 'Bus', labelKey: 'parent.tab.bus', Icon: BusTabIcon },
  { route: 'Ai', labelKey: 'parent.tab.ai', Icon: AiTabIcon },
  { route: 'Settings', labelKey: 'parent.tab.settings', Icon: SettingsTabIcon },
];

export const TEACHER_TABS: readonly TabItem<keyof TeacherTabParamList>[] = [
  { route: 'Dashboard', labelKey: 'teacher.tab.dashboard', Icon: HomeTabIcon },
  { route: 'Attendance', labelKey: 'teacher.tab.attendance', Icon: AttendanceTabIcon },
  { route: 'Chat', labelKey: 'teacher.tab.chat', Icon: ChatTabIcon },
  { route: 'Calendar', labelKey: 'teacher.tab.calendar', Icon: CalendarTabIcon },
  { route: 'Announcements', labelKey: 'teacher.tab.announcements', Icon: AnnouncementsTabIcon },
  { route: 'Timetable', labelKey: 'timetable.title', Icon: TimetableTabIcon },
  { route: 'Diary', labelKey: 'diary.title', Icon: DiaryTabIcon },
  { route: 'Homework', labelKey: 'teacher.tab.homework', Icon: HomeworkTabIcon },
  { route: 'Meetings', labelKey: 'meetings.tab', Icon: MeetingsTabIcon },
  { route: 'Marks', labelKey: 'teacher.tab.marks', Icon: MarksTabIcon },
  { route: 'Leave', labelKey: 'teacher.tab.leave', Icon: LeaveTabIcon },
  { route: 'Health', labelKey: 'health.tab', Icon: HealthTabIcon },
  { route: 'Covers', labelKey: 'teacher.covers.title', Icon: CoverTabIcon },
  { route: 'OwnLeave', labelKey: 'teacher.ownLeave.title', Icon: LeaveTabIcon },
  { route: 'Settings', labelKey: 'teacher.tab.settings', Icon: SettingsTabIcon },
];

/** ponytail: 58pt per slot fits four labelled tabs on ~390pt phones; raise if Malayalam labels clip. */
const TAB_MIN_WIDTH = 58;

export type TabSplit<T extends TabItem> = { visible: T[]; overflow: T[] };

/** Fit as many tabs as the dock allows, reserving one slot for the overflow button when needed. */
export function splitTabs<T extends TabItem>(items: readonly T[], dockWidth: number): TabSplit<T> {
  const slots = Math.floor(dockWidth / TAB_MIN_WIDTH);
  if (items.length <= slots) return { visible: [...items], overflow: [] };

  const visibleCount = Math.max(2, slots - 1);
  return { visible: items.slice(0, visibleCount), overflow: items.slice(visibleCount) };
}
