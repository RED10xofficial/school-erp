import { apiFetch } from './http';

export type Answer = 'yes' | 'no';

/** F43. `open` and `reply` are for families; teachers get the question alone. */
export type EventQuestion = {
  kind: 'rsvp' | 'permission';
  answer_by: string;
  open?: boolean;
  /** `outdated`: given before the event was moved, so it has to be given again. */
  reply?: { answer: Answer; at: string; mine: boolean; outdated: boolean } | null;
};

export type EventReplyRow = {
  student_id: string;
  name: string;
  answer: Answer | null;
  answered_by: string | null;
  answered_at: string | null;
  outdated: boolean;
  paused: boolean;
};
export type EventReplies = { event: CalendarEvent; expired: boolean; rows: EventReplyRow[] };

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
  question?: EventQuestion | null;
  moved_from?: { start_date: string; end_date: string } | null;
  cancelled?: { note: string } | null;
  /** For teachers: the own class is asked. */
  class_asked?: boolean;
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

/** With the question and dates on the screen: an answer never counts for ones the parent has not seen. */
export async function replyToEventMobile(token: string, event: CalendarEvent, answer: Answer) {
  const { id, question, start_date, end_date } = event;
  return apiFetch(
    `/v1/linked-contact/calendar/events/${encodeURIComponent(id)}/reply`,
    { method: 'POST', body: JSON.stringify({ answer, kind: question?.kind, start_date, end_date }) },
    token,
  );
}

const repliesPath = (eventId: string) => `/v1/teacher/calendar/events/${encodeURIComponent(eventId)}/replies`;

export const getEventRepliesMobile = (token: string, eventId: string) =>
  apiFetch(repliesPath(eventId), { method: 'GET' }, token);

export const getEventRepliesPageMobile = (token: string, eventId: string, language: string) =>
  apiFetch(`${repliesPath(eventId)}/print?lang=${language === 'ml' ? 'ml' : 'en'}`, { method: 'GET' }, token);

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
