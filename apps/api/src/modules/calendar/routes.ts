import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { afterResponse, notifyEvent } from '../push/notify';
import {
  createCalendarEvent,
  createTeacherCalendarNote,
  deleteCalendarEvent,
  deleteTeacherCalendarNote,
  eventSummary,
  listAdminCalendarEvents,
  listTeacherCalendarNotes,
  listTeacherOfficialCalendarEvents,
  updateTeacherCalendarNote,
  type CalendarEvent,
  type CalendarEventScope,
} from './calendar-store';
import { addKeralaHolidays, holidayList, HOLIDAY_KEYS } from './kerala-holidays';
import {
  cancelEvent,
  changeEvent,
  childCalendar,
  classReplies,
  eventStudentIds,
  mayDelete,
  officeReplies,
  questionProblem,
  repliesPage,
  saveReply,
  withClassAsked,
} from './event-replies';

const FEATURE = 'calendar';

function err(code: string, message: string) {
  return { error: { code, message } };
}

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const question = z.object({
  kind: z.enum(['rsvp', 'permission']),
  answer_by: z.string(),
  class_ids: z.array(z.string().min(1)).max(100).nullable().default(null),
});
const changeBody = z.object({ start_date: z.string(), end_date: z.string(), question: question.nullable().default(null) });
const cancelBody = z.object({ note: z.string().trim().default('') });
const replyBody = z.object({ answer: z.enum(['yes', 'no']), kind: question.shape.kind, start_date: z.string(), end_date: z.string() });

const holidaysBody = z.object({
  year: z.number().int(),
  holidays: z.array(z.object({ key: z.enum(HOLIDAY_KEYS as [string, ...string[]]), date: z.string() })).min(1).max(HOLIDAY_KEYS.length),
});

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  NOT_FOR_THIS_EVENT: [422, 'A holiday or repeating event cannot have a question'],
  BAD_ANSWER_BY: [422, 'The last day to answer must be from today up to the event'],
  BAD_CLASSES: [422, 'Choose the classes to ask'],
  BAD_DATES: [422, 'Choose dates from today on'],
  BAD_NOTE: [422, 'The note is too long'],
  NOT_LINKED: [403, 'Not linked to this student'],
  FROZEN: [403, 'Student access is frozen'],
  NOT_SET: [404, 'Active child not set'],
  NOT_FOUND: [404, 'Event not found'],
  CANCELLED: [409, 'The event is cancelled'],
  OVER: [409, 'The event is over'],
  RECURRING: [409, 'A repeating event cannot be moved'],
  HAS_REPLIES: [409, 'Families have already answered'],
  CLOSED: [409, 'The last day to answer has passed'],
  CHANGED: [409, 'The event has changed'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json(err(code, message), status);
}

async function parseBody<S extends z.ZodTypeAny>(c: Ctx, schema: S): Promise<z.infer<S> | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

/** Audited, with an alert to the families when there is something to tell them. */
async function saved(c: Ctx, action: string, event: CalendarEvent, alert: 'event_question' | 'event_changed' | null) {
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: `calendar.${action}`,
    meta: { event_id: event.id, start_date: event.start_date, end_date: event.end_date, question: event.question?.kind ?? '' },
  });
  logFeatureSuccess(c, FEATURE, `admin_${action}`);
  if (alert) await afterResponse(c, eventStudentIds(c.env.KV, event).then((ids) => notifyEvent(c.env, alert, ids)));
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
    question?: unknown;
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

  const asked = question.nullable().default(null).safeParse(body.question);
  if (!asked.success) return fail(c, 'admin_create', 'VALIDATION_ERROR');
  if (asked.data) {
    const event = {
      start_date: body.start_date ?? '',
      end_date: body.end_date ?? '',
      kind: body.kind,
      recurrence: body.recurrence,
      scope: body.scope ?? 'school',
    };
    const problem = await questionProblem(c.env.KV, event, asked.data);
    if (problem) return fail(c, 'admin_create', problem);
  }

  const result = await createCalendarEvent(c.env.KV, {
    question: asked.data,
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

  if (result.event.question) await saved(c, 'asked', result.event, 'event_question');
  logFeatureSuccess(c, FEATURE, 'admin_create');
  return c.json({ event: eventSummary(result.event) }, 201);
}

export async function deleteAdminCalendarEventRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  if (!(await mayDelete(c.env.KV, pathId(c, 'eventId')))) return fail(c, 'admin_delete', 'HAS_REPLIES');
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
  const result = await childCalendar(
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
  return c.json({ data: await withClassAsked(c.env.KV, c.get('userId'), result.data) });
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

// --- F43: questions, answers, moving and cancelling ---

async function putChange(c: Ctx) {
  const body = await parseBody(c, changeBody);
  if (!body) return fail(c, 'admin_change', 'VALIDATION_ERROR');
  const result = await changeEvent(c.env.KV, pathId(c, 'eventId'), body);
  if (!result.ok) return fail(c, 'admin_change', result.code);
  await saved(c, 'changed', result.event, result.alert);
  return c.json({ event: eventSummary(result.event) });
}

async function postCancel(c: Ctx) {
  const body = await parseBody(c, cancelBody);
  if (!body) return fail(c, 'admin_cancel', 'VALIDATION_ERROR');
  const result = await cancelEvent(c.env.KV, pathId(c, 'eventId'), body.note);
  if (!result.ok) return fail(c, 'admin_cancel', result.code);
  await saved(c, 'cancelled', result.event, result.alert);
  return c.json({ event: eventSummary(result.event) });
}

async function postReply(c: Ctx) {
  const body = await parseBody(c, replyBody);
  if (!body) return fail(c, 'reply', 'VALIDATION_ERROR');
  const userId = c.get('userId');
  const result = await saveReply(c.env.KV, userId, c.get('session').activeStudentId, pathId(c, 'eventId'), body);
  if (!result.ok) return fail(c, 'reply', result.code);
  // A permission must stay provable after the answer is changed.
  if (result.event.question!.kind === 'permission') {
    await appendAuditEvent(c.env.KV, {
      actorUserId: userId,
      action: `calendar.permission_${body.answer}`,
      meta: { event_id: result.event.id, student_id: result.student_id, start_date: result.event.start_date },
    });
  }
  logFeatureSuccess(c, FEATURE, 'reply');
  return c.json({ ok: true });
}

// --- F58: Kerala holidays ---

async function getHolidays(c: Ctx) {
  const data = await holidayList(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'holidays_list');
  return c.json({ data });
}

async function postHolidays(c: Ctx) {
  const body = await parseBody(c, holidaysBody);
  if (!body) return fail(c, 'holidays_add', 'VALIDATION_ERROR');
  const result = await addKeralaHolidays(c.env.KV, c.get('userId'), body.year, body.holidays);
  if (!result.ok) return fail(c, 'holidays_add', result.code);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'calendar.holidays_added',
    meta: { year: String(body.year), count: String(result.events.length) },
  });
  logFeatureSuccess(c, FEATURE, 'holidays_add', { count: result.events.length });
  return c.json({ data: result.events.map(eventSummary) }, 201);
}

const reportOf = (c: Ctx, who: 'office' | 'teacher') =>
  who === 'office'
    ? officeReplies(c.env.KV, pathId(c, 'eventId'))
    : classReplies(c.env.KV, c.get('userId'), pathId(c, 'eventId'));

const getReplies = (who: 'office' | 'teacher') => async (c: Ctx) => {
  const report = await reportOf(c, who);
  if (!report) return fail(c, 'replies', 'NOT_FOUND');
  logFeatureSuccess(c, FEATURE, 'replies', { count: report.rows.length });
  return c.json(report);
};

const getRepliesPage = (who: 'office' | 'teacher') => async (c: Ctx) => {
  const report = await reportOf(c, who);
  if (!report) return fail(c, 'replies_print', 'NOT_FOUND');
  logFeatureSuccess(c, FEATURE, 'replies_print');
  return c.json({ html: await repliesPage(c.env.KV, report, c.req.query('lang') === 'ml' ? 'ml' : 'en') });
};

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

  app.get('/v1/admin/calendar/holidays', ...admin, getHolidays);
  app.post('/v1/admin/calendar/holidays', ...admin, postHolidays);
  app.put('/v1/admin/calendar/events/:eventId', ...admin, putChange);
  app.post('/v1/admin/calendar/events/:eventId/cancel', ...admin, postCancel);
  app.get('/v1/admin/calendar/events/:eventId/replies', ...admin, getReplies('office'));
  app.get('/v1/admin/calendar/events/:eventId/replies/print', ...admin, getRepliesPage('office'));
  app.get('/v1/teacher/calendar/events/:eventId/replies', ...teacher, getReplies('teacher'));
  app.get('/v1/teacher/calendar/events/:eventId/replies/print', ...teacher, getRepliesPage('teacher'));
  const limit = rateLimit({ windowSecs: 60, maxRequests: 20, keyPrefix: 'rl:event-replies' });
  app.post('/v1/linked-contact/calendar/events/:eventId/reply', ...linkedContact, limit, postReply);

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
