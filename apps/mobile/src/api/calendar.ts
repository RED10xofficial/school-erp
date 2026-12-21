import { apiFetch } from './http';

export type CalendarEvent = {
  id: string;
  title: string;
  body: string;
  start_date: string;
  end_date: string;
  scope: 'school' | 'class' | 'division';
  class_id: string | null;
  division_id: string | null;
  kind: 'event' | 'holiday';
  holiday_type: 'government' | 'school' | 'special' | null;
  recurrence: 'none' | 'weekly' | 'monthly' | 'yearly';
  recurrence_until: string | null;
  published: boolean;
  published_at: string | null;
  author_user_id: string;
  created_at: string;
};

export type TeacherCalendarNote = {
  id: string;
  teacher_id: string;
  date: string;
  note: string;
  created_at: string;
  updated_at: string;
};

export async function listLinkedContactCalendarEventsMobile(token: string) {
  return apiFetch('/v1/linked-contact/calendar/events', { method: 'GET' }, token);
}

export async function listTeacherCalendarEventsMobile(token: string) {
  return apiFetch('/v1/teacher/calendar/events', { method: 'GET' }, token);
}

export async function listTeacherCalendarNotesMobile(token: string) {
  return apiFetch('/v1/teacher/calendar/notes', { method: 'GET' }, token);
}

export async function createTeacherCalendarNoteMobile(
  token: string,
  payload: { date: string; note: string },
) {
  return apiFetch('/v1/teacher/calendar/notes', { method: 'POST', body: JSON.stringify(payload) }, token);
}

export async function deleteTeacherCalendarNoteMobile(token: string, noteId: string) {
  return apiFetch(`/v1/teacher/calendar/notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' }, token);
}
