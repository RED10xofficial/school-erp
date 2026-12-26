import type { AnnouncementSummary } from './announcements';
import type { BusRide, BusServiceStatus } from './bus';
import { apiFetch } from './http';
import { parentInboxPath, type InboxKind, type ParentInboxParams } from './inbox-query';

export { INBOX_KINDS, type InboxFilter, type InboxKind } from './inbox-query';

type Content =
  | { type: 'notice'; notice: AnnouncementSummary }
  | { type: 'emergency'; state: 'active' | 'clear'; text: { en: string; ml: string } }
  | { type: 'alert'; alert: string }
  | { type: 'homework'; title: string; subject_name: string; due_on: string }
  | { type: 'fee'; event: 'added' | 'overdue' | 'paid' | 'refund' | 'correction'; title: string; amount_paise: number; due_on: string | null };
export type InboxItem = { id: string; kind: InboxKind; at: string; pinned: boolean; is_new: boolean } & Content;

export type InboxPage = { as_of: string; data: InboxItem[]; total: number; next_cursor: string | null };

export type ChildToday = {
  /** The day in India. */
  today: string;
  /** F55 — soonest first. */
  bring?: { date: string; subject_name: string | null; text: string }[];
  homework: { count: number; items: { id: string; title: string; subject_name: string; due_on: string }[] };
  bus: {
    route_name: string;
    service_status: BusServiceStatus;
    stop_name: string;
    pickup_time: string | null;
    drop_time: string | null;
    /** F51 — the last thing the driver marked today. */
    ride: (BusRide & { direction: 'morning' | 'afternoon' }) | null;
    trip: { direction: 'morning' | 'afternoon'; skipped: boolean; stops_away: number | null; expected: string | null } | null;
  } | null;
  events: { id: string; title: string; date: string }[];
  meetings: { id: string; teacher_name: string; date: string; time: string }[];
  fees: { amount_paise: number; overdue_paise: number; due_on: string | null } | null;
  /** F57 — still to send. */
  documents?: { count: number; due_on: string | null } | null;
  new_count: number;
};

export function getInboxMobile(token: string, params: ParentInboxParams) {
  return apiFetch(parentInboxPath(params), { method: 'GET' }, token);
}

/** `until` is the time of the list that was shown. */
export function saveInboxSeenMobile(token: string, until: string) {
  return apiFetch('/v1/linked-contact/inbox/seen', { method: 'PUT', body: JSON.stringify({ until }) }, token);
}

export function getChildTodayMobile(token: string) {
  return apiFetch('/v1/linked-contact/today', { method: 'GET' }, token);
}
