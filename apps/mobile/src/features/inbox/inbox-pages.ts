import type { InboxItem } from '../../api/inbox';

/** The page an inbox item opens. A notice is read in the inbox itself. */
export type InboxTarget =
  | 'Attendance'
  | 'Pickup'
  | 'Health'
  | 'Bus'
  | 'DataRequests'
  | 'Certificates'
  | 'Cases'
  | 'Calendar'
  | 'Meetings'
  | 'Chat'
  | 'Homework'
  | 'StudyMaterial'
  | 'Diary'
  | 'Documents'
  | 'Fees';

const PAGE_OF_ALERT: Record<string, InboxTarget> = {
  absent: 'Attendance',
  attendance_changed: 'Attendance',
  late: 'Attendance',
  pickup_answered: 'Pickup',
  pickup_collected: 'Pickup',
  pickup_people: 'Pickup',
  sick_room: 'Health',
  bus_delayed: 'Bus',
  bus_not_running: 'Bus',
  bus_normal: 'Bus',
  bus_breakdown: 'Bus',
  bus_route_changed: 'Bus',
  bus_stop_skipped: 'Bus',
  bus_stop_back: 'Bus',
  bus_place_changed: 'Bus',
  bus_offer: 'Bus',
  bus_offer_soon: 'Bus',
  bus_relief: 'Bus',
  bus_on: 'Bus',
  bus_off: 'Bus',
  bus_at_school: 'Bus',
  bus_not_boarded: 'Bus',
  request_updated: 'DataRequests',
  certificate: 'Certificates',
  case_answered: 'Cases',
  event_question: 'Calendar',
  event_changed: 'Calendar',
  event_soon: 'Calendar',
  answer_soon: 'Calendar',
  meeting_soon: 'Meetings',
  document_soon: 'Documents',
  chat: 'Chat',
  homework_missed: 'Homework',
  homework_comment: 'Homework',
  material_added: 'StudyMaterial',
  bring: 'Diary',
  document_asked: 'Documents',
  document_returned: 'Documents',
};
export const KNOWN_ALERTS = Object.keys(PAGE_OF_ALERT);

export function targetOf(item: InboxItem): InboxTarget | null {
  if (item.type === 'alert') return PAGE_OF_ALERT[item.alert] ?? null;
  if (item.type === 'homework') return 'Homework';
  if (item.type === 'fee') return 'Fees';
  return null;
}

/** The words for an alert; a newer server may send one this app does not know. */
export const alertTextKey = (alert: string) => `parent.inbox.alert.${alert in PAGE_OF_ALERT ? alert : 'other'}`;
