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
};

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
  publish: true;
};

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
  remove(eventId: string) {
    return fetch(`/v1/admin/calendar/events/${eventId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
  },
};
