import { type Context, type Hono } from 'hono';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import {
  createCalendarEvent,
  createTeacherCalendarNote,
  deleteCalendarEvent,
  deleteTeacherCalendarNote,
  eventSummary,
  listAdminCalendarEvents,
  listLinkedContactCalendarEvents,
  listTeacherCalendarNotes,
  listTeacherOfficialCalendarEvents,
  updateTeacherCalendarNote,
  type CalendarEventScope,
} from './calendar-store';

const FEATURE = 'calendar';

function err(code: string, message: string) {
  return { error: { code, message } };
}

function pathId(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>, name: string): string {
  return c.req.param(name) ?? '';
}

export async function getAdminCalendarEventsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const rows = await listAdminCalendarEvents(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'admin_list');
  return c.json({ data: rows.map(eventSummary) });
}

export async function postAdminCalendarEventRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  let body: {
    title?: string;
    body?: string;
    start_date?: string;
    end_date?: string;
    scope?: CalendarEventScope;
    class_id?: string;
    division_id?: string;
    publish?: boolean;
    kind?: 'event' | 'holiday';
    holiday_type?: 'government' | 'school' | 'special' | null;
    recurrence?: 'none' | 'weekly' | 'monthly' | 'yearly';
    recurrence_until?: string | null;
  };
  try {
    body = await c.req.json();
  } catch {
    logFeatureError(c, FEATURE, 'admin_create', 'VALIDATION');
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  if (body.publish !== true) {
    logFeatureError(c, FEATURE, 'admin_create', 'VALIDATION');
    return c.json(err('VALIDATION_ERROR', 'Official events require publish=true'), 422);
  }

  const result = await createCalendarEvent(c.env.KV, {
    author_user_id: c.get('userId'),
    title: body.title ?? '',
    body: body.body ?? '',
    start_date: body.start_date ?? '',
    end_date: body.end_date ?? body.start_date ?? '',
    scope: body.scope ?? 'school',
    class_id: body.class_id ?? null,
    division_id: body.division_id ?? null,
    publish: true,
    kind: body.kind,
    holiday_type: body.holiday_type ?? null,
    recurrence: body.recurrence,
    recurrence_until: body.recurrence_until ?? null,
  });

  if (!result.ok) {
    logFeatureError(c, FEATURE, 'admin_create', result.code);
    if (result.code === 'UNPROCESSABLE') return c.json(err('UNPROCESSABLE', result.message), 422);
    return c.json(err('VALIDATION_ERROR', result.message), 422);
  }

  logFeatureSuccess(c, FEATURE, 'admin_create');
  return c.json({ event: eventSummary(result.event) }, 201);
}

export async function deleteAdminCalendarEventRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const result = await deleteCalendarEvent(c.env.KV, pathId(c, 'eventId'));
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'admin_delete', result.code);
    return c.json(err('NOT_FOUND', 'Event not found'), 404);
  }
  logFeatureSuccess(c, FEATURE, 'admin_delete');
  return c.body(null, 204);
}

export async function getLinkedContactCalendarEventsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const result = await listLinkedContactCalendarEvents(
    c.env.KV,
    c.get('userId'),
    c.get('session').activeStudentId,
  );
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'parent_list', result.code);
    if (result.code === 'NOT_SET') return c.json(err('NOT_FOUND', 'Active child not set'), 404);
    if (result.code === 'FROZEN') return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Student not found'), 404);
    return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'parent_list');
  return c.json({ data: result.data });
}

export async function getTeacherCalendarEventsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const result = await listTeacherOfficialCalendarEvents(c.env.KV, c.get('userId'));
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'teacher_events_list', result.code);
    return c.json(err('FORBIDDEN', 'Teacher access required'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'teacher_events_list');
  return c.json({ data: result.data });
}

export async function getTeacherCalendarNotesRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const result = await listTeacherCalendarNotes(c.env.KV, c.get('userId'));
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'teacher_notes_list', result.code);
    return c.json(err('FORBIDDEN', 'Teacher access required'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'teacher_notes_list');
  return c.json({ data: result.data });
}

export async function postTeacherCalendarNoteRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  let body: { date?: string; note?: string };
  try {
    body = await c.req.json();
  } catch {
    logFeatureError(c, FEATURE, 'teacher_note_create', 'VALIDATION');
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const result = await createTeacherCalendarNote(c.env.KV, c.get('userId'), {
    date: body.date ?? '',
    note: body.note ?? '',
  });
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'teacher_note_create', result.code);
    if (result.code === 'NOT_TEACHER') return c.json(err('FORBIDDEN', 'Teacher access required'), 403);
    return c.json(err('VALIDATION_ERROR', result.message ?? 'Invalid note'), 422);
  }
  logFeatureSuccess(c, FEATURE, 'teacher_note_create');
  return c.json({ note: result.note }, 201);
}

export async function patchTeacherCalendarNoteRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  let body: { date?: string; note?: string };
  try {
    body = await c.req.json();
  } catch {
    logFeatureError(c, FEATURE, 'teacher_note_update', 'VALIDATION');
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const result = await updateTeacherCalendarNote(c.env.KV, c.get('userId'), pathId(c, 'noteId'), body);
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'teacher_note_update', result.code);
    if (result.code === 'NOT_TEACHER') return c.json(err('FORBIDDEN', 'Teacher access required'), 403);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Note not found'), 404);
    if (result.code === 'FORBIDDEN') return c.json(err('FORBIDDEN', 'Not your note'), 403);
    return c.json(err('VALIDATION_ERROR', result.message ?? 'Invalid note'), 422);
  }
  logFeatureSuccess(c, FEATURE, 'teacher_note_update');
  return c.json({ note: result.note });
}

export async function deleteTeacherCalendarNoteRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const result = await deleteTeacherCalendarNote(c.env.KV, c.get('userId'), pathId(c, 'noteId'));
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'teacher_note_delete', result.code);
    if (result.code === 'NOT_TEACHER') return c.json(err('FORBIDDEN', 'Teacher access required'), 403);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Note not found'), 404);
    if (result.code === 'FORBIDDEN') return c.json(err('FORBIDDEN', 'Not your note'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'teacher_note_delete');
  return c.body(null, 204);
}

export function registerCalendarRoutes(
  app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const linkedContact = [
    sessionAuth,
    requireCapability('LinkedContact'),
    requireMode('LinkedContact'),
  ] as const;
  const teacher = [
    sessionAuth,
    requireCapability('Teacher'),
    requireMode('Teacher'),
  ] as const;
  const admin = [sessionAuth, requireCapability('Admin')] as const;

  app.get('/v1/admin/calendar/events', ...admin, getAdminCalendarEventsRoute);
  app.post('/v1/admin/calendar/events', ...admin, postAdminCalendarEventRoute);
  app.delete('/v1/admin/calendar/events/:eventId', ...admin, deleteAdminCalendarEventRoute);

  app.get(
    '/v1/linked-contact/calendar/events',
    ...linkedContact,
    getLinkedContactCalendarEventsRoute,
  );

  app.get('/v1/teacher/calendar/events', ...teacher, getTeacherCalendarEventsRoute);
  app.get('/v1/teacher/calendar/notes', ...teacher, getTeacherCalendarNotesRoute);
  app.post('/v1/teacher/calendar/notes', ...teacher, postTeacherCalendarNoteRoute);
  app.patch('/v1/teacher/calendar/notes/:noteId', ...teacher, patchTeacherCalendarNoteRoute);
  app.delete('/v1/teacher/calendar/notes/:noteId', ...teacher, deleteTeacherCalendarNoteRoute);
}
