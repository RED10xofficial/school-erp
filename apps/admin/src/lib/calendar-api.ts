import type { ApiError } from './auth-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, { credentials: 'include', ...init });
  const body = (await res.json()) as T & ApiError;
  if (!res.ok) return { ok: false, status: res.status, body };
  return { ok: true, body };
}

function jsonHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json' };
}

export type CalendarEventScope = 'school' | 'class' | 'division';
export type CalendarEventKind = 'event' | 'holiday';
export type CalendarHolidayType = 'government' | 'school' | 'special';
export type CalendarRecurrence = 'none' | 'weekly' | 'monthly' | 'yearly';

/** F43 — asked of the families the event is for, or only of some classes. */
export type EventQuestion = { kind: 'rsvp' | 'permission'; answer_by: string; class_ids: string[] | null };

export type CalendarEvent = {
  id: string;
  title: string;
  body: string;
  start_date: string;
  end_date: string;
  scope: CalendarEventScope;
  class_id: string | null;
  division_id: string | null;
  kind: CalendarEventKind;
  holiday_type: CalendarHolidayType | null;
  recurrence: CalendarRecurrence;
  recurrence_until: string | null;
  published: boolean;
  published_at: string | null;
  author_user_id: string;
  created_at: string;
  question: EventQuestion | null;
  /** The dates before it was last moved. */
  moved_from: { start_date: string; end_date: string } | null;
  cancelled: { note: string } | null;
};

export type ReplyRow = {
  student_id: string;
  name: string;
  admission_no: string;
  class_label: string;
  answer: 'yes' | 'no' | null;
  answered_by: string | null;
  answered_at: string | null;
  outdated: boolean;
  paused: boolean;
};
export type EventReplies = { event: CalendarEvent; expired: boolean; rows: ReplyRow[] };
export type ChangeEventInput = { start_date: string; end_date: string; question: EventQuestion | null };

export type CalendarEventPage = { data: CalendarEvent[] };

export type CreateCalendarEventInput = {
  title: string;
  body: string;
  start_date: string;
  end_date: string;
  scope: CalendarEventScope;
  class_id?: string;
  division_id?: string;
  kind?: CalendarEventKind;
  holiday_type?: CalendarHolidayType | null;
  recurrence?: CalendarRecurrence;
  recurrence_until?: string | null;
  question?: EventQuestion | null;
  publish: true;
};

/** F58 — `date` is null when the state has not announced it. */
export type Holiday = { key: string; en: string; ml: string; date: string | null; moon: boolean; on_calendar: boolean };
export type HolidayYear = { year: number; complete: boolean; holidays: Holiday[] };

const path = (eventId: string) => `/v1/admin/calendar/events/${encodeURIComponent(eventId)}`;

export const calendarApi = {
  list() {
    return request<CalendarEventPage>('/v1/admin/calendar/events');
  },
  create(input: CreateCalendarEventInput) {
    return request<{ event: CalendarEvent }>('/v1/admin/calendar/events', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(input),
    });
  },
  holidays() {
    return request<{ data: HolidayYear[] }>('/v1/admin/calendar/holidays');
  },
  addHolidays(year: number, holidays: { key: string; date: string }[]) {
    return request<CalendarEventPage>('/v1/admin/calendar/holidays', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ year, holidays }),
    });
  },
  async remove(eventId: string): Promise<{ ok: true } | { ok: false; code?: string }> {
    const res = await fetch(path(eventId), { method: 'DELETE', credentials: 'include' });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as ApiError | null;
    return { ok: false, code: body?.error?.code };
  },
  change(eventId: string, input: ChangeEventInput) {
    return request<{ event: CalendarEvent }>(path(eventId), {
      method: 'PUT',
      headers: jsonHeaders(),
      body: JSON.stringify(input),
    });
  },
  cancel(eventId: string, note: string) {
    return request<{ event: CalendarEvent }>(`${path(eventId)}/cancel`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ note }),
    });
  },
  replies(eventId: string) {
    return request<EventReplies>(`${path(eventId)}/replies`);
  },
  repliesPage(eventId: string, language: 'en' | 'ml') {
    return request<{ html: string }>(`${path(eventId)}/replies/print?lang=${language}`);
  },
};

const KNOWN_ERRORS = [
  'BAD_ANSWER_BY',
  'BAD_CLASSES',
  'BAD_DATES',
  'HAS_REPLIES',
  'CANCELLED',
  'OVER',
];

/** Key of the message for a refused save. */
export const eventError = (code: string | undefined, fallback: 'create' | 'delete' | 'save') =>
  `admin.calendar.error.${code && KNOWN_ERRORS.includes(code) ? code : fallback}`;
