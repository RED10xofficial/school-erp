import {
  findTeacherByUserId,
  getClass,
  getDivision,
  getStudent,
  linkedContactStudentView,
} from '../roster/roster-store';
import { placementPeriods } from '../roster/placements';
import { resolveTeacherContext } from '../attendance/attendance-store';

export type CalendarEventScope = 'school' | 'class' | 'division';
export type CalendarEventKind = 'event' | 'holiday';
export type CalendarHolidayType = 'government' | 'school' | 'special';
export type CalendarRecurrence = 'none' | 'weekly' | 'monthly' | 'yearly';

/** F43 — asked of the families the event is for, or only of some classes. */
export type EventQuestion = {
  kind: 'rsvp' | 'permission';
  /** The last day to answer. */
  answer_by: string;
  /** Null = every class the event is for. */
  class_ids: string[] | null;
};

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
  /** F43. Missing on older records = null. */
  question: EventQuestion | null;
  moved_from: { start_date: string; end_date: string } | null;
  cancelled: { at: string; note: string } | null;
  /** F58 — which holiday of the Kerala list it is, also after it was moved. */
  preset: string | null;
};

export type TeacherCalendarNote = {
  id: string;
  teacher_id: string;
  date: string;
  note: string;
  created_at: string;
  updated_at: string;
};

const P = {
  event: 'calendar:event:',
  allEvents: 'calendar:all-event-ids',
  schoolEvents: 'calendar:school-event-ids',
  classEvents: (classId: string) => `calendar:class:${classId}:event-ids`,
  divisionEvents: (classId: string, divisionId: string) =>
    `calendar:division:${classId}:${divisionId}:event-ids`,
  note: 'calendar:note:',
  teacherNotes: (teacherId: string) => `calendar:teacher:${teacherId}:note-ids`,
};

const TITLE_MAX = 200;
const BODY_MAX = 4000;
const NOTE_MAX = 2000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

async function prependId(kv: KVNamespace, key: string, id: string): Promise<void> {
  const ids = (await getJson<string[]>(kv, key)) ?? [];
  if (!ids.includes(id)) {
    ids.unshift(id);
    await putJson(kv, key, ids);
  }
}

async function removeId(kv: KVNamespace, key: string, id: string): Promise<void> {
  const ids = (await getJson<string[]>(kv, key)) ?? [];
  await putJson(
    kv,
    key,
    ids.filter((row) => row !== id),
  );
}

function newEventId(): string {
  return `cal_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function newNoteId(): string {
  return `caln_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function parseIsoDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || !ISO_DATE.test(raw)) return null;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return raw;
}

function normalizeEvent(raw: Partial<CalendarEvent> & Pick<CalendarEvent, 'id' | 'title' | 'start_date' | 'end_date' | 'scope'>): CalendarEvent {
  return {
    id: raw.id,
    title: raw.title,
    body: raw.body ?? '',
    start_date: raw.start_date,
    end_date: raw.end_date,
    scope: raw.scope,
    class_id: raw.class_id ?? null,
    division_id: raw.division_id ?? null,
    kind: raw.kind ?? 'event',
    holiday_type: raw.holiday_type ?? null,
    recurrence: raw.recurrence ?? 'none',
    recurrence_until: raw.recurrence_until ?? null,
    published: raw.published ?? false,
    published_at: raw.published_at ?? null,
    author_user_id: raw.author_user_id ?? '',
    created_at: raw.created_at ?? new Date().toISOString(),
    question: raw.question ?? null,
    moved_from: raw.moved_from ?? null,
    cancelled: raw.cancelled ?? null,
    preset: raw.preset ?? null,
  };
}

function eventSummary(row: CalendarEvent) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    start_date: row.start_date,
    end_date: row.end_date,
    scope: row.scope,
    class_id: row.class_id,
    division_id: row.division_id,
    kind: row.kind,
    holiday_type: row.holiday_type,
    recurrence: row.recurrence,
    recurrence_until: row.recurrence_until,
    published: row.published,
    published_at: row.published_at,
    author_user_id: row.author_user_id,
    created_at: row.created_at,
    question: row.question,
    moved_from: row.moved_from,
    cancelled: row.cancelled && { note: row.cancelled.note },
  };
}

export async function getCalendarEvent(kv: KVNamespace, id: string): Promise<CalendarEvent | null> {
  const row = await getJson<CalendarEvent>(kv, `${P.event}${id}`);
  return row ? normalizeEvent(row) : null;
}

/** For an event that exists already: who it is for never changes, so neither do the lists. */
export const putCalendarEvent = (kv: KVNamespace, row: CalendarEvent) => putJson(kv, `${P.event}${row.id}`, row);

async function indexEvent(kv: KVNamespace, row: CalendarEvent): Promise<void> {
  await prependId(kv, P.allEvents, row.id);
  if (!row.published) return;
  if (row.scope === 'school') await prependId(kv, P.schoolEvents, row.id);
  if (row.scope === 'class' && row.class_id) {
    await prependId(kv, P.classEvents(row.class_id), row.id);
  }
  if (row.scope === 'division' && row.class_id && row.division_id) {
    await prependId(kv, P.divisionEvents(row.class_id, row.division_id), row.id);
  }
}

async function deindexEvent(kv: KVNamespace, row: CalendarEvent): Promise<void> {
  await removeId(kv, P.allEvents, row.id);
  await removeId(kv, P.schoolEvents, row.id);
  if (row.class_id) await removeId(kv, P.classEvents(row.class_id), row.id);
  if (row.class_id && row.division_id) {
    await removeId(kv, P.divisionEvents(row.class_id, row.division_id), row.id);
  }
}

async function loadEventsByIds(kv: KVNamespace, ids: string[]): Promise<CalendarEvent[]> {
  const out: CalendarEvent[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const row = await getJson<CalendarEvent>(kv, `${P.event}${id}`);
    if (row?.published) out.push(normalizeEvent(row));
  }
  return out.sort((a, b) => b.start_date.localeCompare(a.start_date));
}

const dayNumber = (date: string) => Date.parse(date) / 86_400_000;

/** Whether an event, with its repeats, falls on this day. */
export function occursOn(event: CalendarEvent, date: string): boolean {
  if (event.recurrence === 'none') return event.start_date <= date && date <= event.end_date;
  const length = dayNumber(event.end_date) - dayNumber(event.start_date);
  for (let back = 0; back <= length; back += 1) {
    const first = new Date((dayNumber(date) - back) * 86_400_000).toISOString().slice(0, 10);
    if (first < event.start_date) return false;
    if (event.recurrence_until && first > event.recurrence_until) continue;
    if (event.recurrence === 'weekly' && (dayNumber(first) - dayNumber(event.start_date)) % 7 === 0) return true;
    if (event.recurrence === 'monthly' && first.slice(8) === event.start_date.slice(8)) return true;
    if (event.recurrence === 'yearly' && first.slice(5) === event.start_date.slice(5)) return true;
  }
  return false;
}

/** Tells for any day whether it is a holiday for the whole school. */
export async function schoolHolidays(kv: KVNamespace): Promise<(date: string) => boolean> {
  const ids = (await getJson<string[]>(kv, P.schoolEvents)) ?? [];
  const holidays = (await loadEventsByIds(kv, ids)).filter((e) => e.kind === 'holiday' && !e.cancelled);
  return (date) => holidays.some((e) => occursOn(e, date));
}

export async function listAdminCalendarEvents(kv: KVNamespace): Promise<CalendarEvent[]> {
  const ids = (await getJson<string[]>(kv, P.allEvents)) ?? [];
  const out: CalendarEvent[] = [];
  for (const id of ids) {
    const row = await getJson<CalendarEvent>(kv, `${P.event}${id}`);
    if (row) out.push(normalizeEvent(row));
  }
  return out.sort((a, b) => b.start_date.localeCompare(a.start_date));
}

export async function createCalendarEvent(
  kv: KVNamespace,
  input: {
    author_user_id: string;
    title: string;
    body: string;
    start_date: string;
    end_date: string;
    scope: CalendarEventScope;
    class_id?: string | null;
    division_id?: string | null;
    publish?: boolean;
    kind?: CalendarEventKind;
    holiday_type?: CalendarHolidayType | null;
    recurrence?: CalendarRecurrence;
    recurrence_until?: string | null;
    /** Already checked with `questionProblem`. */
    question?: EventQuestion | null;
  },
): Promise<
  | { ok: true; event: CalendarEvent }
  | { ok: false; code: 'VALIDATION' | 'UNPROCESSABLE'; message: string }
> {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || title.length > TITLE_MAX) {
    return { ok: false, code: 'VALIDATION', message: 'Title is required (max 200 characters)' };
  }
  if (body.length > BODY_MAX) {
    return { ok: false, code: 'VALIDATION', message: 'Body is too long' };
  }
  const start_date = parseIsoDate(input.start_date);
  const end_date = parseIsoDate(input.end_date);
  if (!start_date || !end_date || start_date > end_date) {
    return { ok: false, code: 'VALIDATION', message: 'Invalid date range' };
  }

  let class_id: string | null = null;
  let division_id: string | null = null;
  if (input.scope === 'class') {
    class_id = input.class_id ?? null;
    if (!class_id || !(await getClass(kv, class_id))) {
      return { ok: false, code: 'UNPROCESSABLE', message: 'Class is required' };
    }
  }
  if (input.scope === 'division') {
    class_id = input.class_id ?? null;
    division_id = input.division_id ?? null;
    if (!class_id || !division_id || !(await getDivision(kv, division_id))) {
      return { ok: false, code: 'UNPROCESSABLE', message: 'Class and division are required' };
    }
  }

  const kind: CalendarEventKind = input.kind === 'holiday' ? 'holiday' : 'event';
  const holiday_type =
    kind === 'holiday'
      ? input.holiday_type === 'government' ||
        input.holiday_type === 'school' ||
        input.holiday_type === 'special'
        ? input.holiday_type
        : 'school'
      : null;
  const recurrence: CalendarRecurrence =
    input.recurrence === 'weekly' ||
    input.recurrence === 'monthly' ||
    input.recurrence === 'yearly'
      ? input.recurrence
      : 'none';
  let recurrence_until: string | null = null;
  if (recurrence !== 'none' && input.recurrence_until) {
    recurrence_until = parseIsoDate(input.recurrence_until);
    if (!recurrence_until || recurrence_until < end_date) {
      return { ok: false, code: 'VALIDATION', message: 'Recurrence end must be on or after event end' };
    }
  }

  const now = new Date().toISOString();
  const published = input.publish === true;
  const row: CalendarEvent = {
    id: newEventId(),
    title,
    body,
    start_date,
    end_date,
    scope: input.scope,
    class_id,
    division_id,
    kind,
    holiday_type,
    recurrence,
    recurrence_until,
    published,
    published_at: published ? now : null,
    author_user_id: input.author_user_id,
    created_at: now,
    question: input.question ?? null,
    moved_from: null,
    cancelled: null,
    preset: null,
  };
  await putJson(kv, `${P.event}${row.id}`, row);
  await indexEvent(kv, row);
  return { ok: true, event: row };
}

/** F58 — many at once, with one write to each list: KV takes one write a second for a key. */
export async function addHolidays(
  kv: KVNamespace,
  userId: string,
  rows: { title: string; date: string; preset: string }[],
): Promise<CalendarEvent[]> {
  if (rows.length === 0) return [];
  const now = new Date().toISOString();
  const events = rows.map(({ title, date, preset }) =>
    normalizeEvent({
      id: newEventId(),
      title,
      start_date: date,
      end_date: date,
      scope: 'school',
      kind: 'holiday',
      holiday_type: 'government',
      published: true,
      published_at: now,
      author_user_id: userId,
      created_at: now,
      preset,
    }),
  );
  await Promise.all(events.map((e) => putCalendarEvent(kv, e)));
  for (const list of [P.allEvents, P.schoolEvents]) {
    const ids = (await getJson<string[]>(kv, list)) ?? [];
    await putJson(kv, list, [...events.map((e) => e.id), ...ids]);
  }
  return events;
}

export async function listLinkedContactCalendarEvents(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null | undefined,
): Promise<
  | { ok: true; data: CalendarEvent[] }
  | { ok: false; code: 'NOT_SET' | 'FROZEN' | 'NOT_LINKED' | 'NOT_FOUND' }
> {
  if (!activeStudentId) return { ok: false, code: 'NOT_SET' };
  const view = await linkedContactStudentView(kv, userId, activeStudentId);
  if (!view.ok) {
    if (view.code === 'FROZEN') return { ok: false, code: 'FROZEN' };
    if (view.code === 'NOT_FOUND') return { ok: false, code: 'NOT_FOUND' };
    return { ok: false, code: 'NOT_LINKED' };
  }
  const student = await getStudent(kv, activeStudentId);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  const schoolIds = (await getJson<string[]>(kv, P.schoolEvents)) ?? [];
  const school = await loadEventsByIds(kv, schoolIds);
  // F41: from every class only the days on which the child was in it.
  const ofClasses = await Promise.all(
    placementPeriods(student).map(async ({ class_id, division_id, covers }) => {
      const ids = [P.classEvents(class_id), P.divisionEvents(class_id, division_id)];
      const lists = await Promise.all(ids.map((key) => getJson<string[]>(kv, key)));
      return (await loadEventsByIds(kv, lists.flatMap((list) => list ?? []))).filter((e) => covers(e.start_date));
    }),
  );
  const seen = new Set<string>();
  const merged = [...school, ...ofClasses.flat()]
    .filter((e) => !seen.has(e.id) && seen.add(e.id))
    .sort((a, b) => b.start_date.localeCompare(a.start_date));
  return { ok: true, data: merged };
}

export async function listTeacherOfficialCalendarEvents(
  kv: KVNamespace,
  userId: string,
): Promise<
  | { ok: true; data: ReturnType<typeof eventSummary>[] }
  | { ok: false; code: 'NOT_TEACHER' }
> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };

  const schoolIds = (await getJson<string[]>(kv, P.schoolEvents)) ?? [];
  const scopedIds: string[] = [...schoolIds];
  const ctx = await resolveTeacherContext(kv, userId);
  if (ctx.ok) {
    scopedIds.push(...((await getJson<string[]>(kv, P.classEvents(ctx.classTeacher.class_id))) ?? []));
    scopedIds.push(
      ...((await getJson<string[]>(
        kv,
        P.divisionEvents(ctx.classTeacher.class_id, ctx.classTeacher.division_id),
      )) ?? []),
    );
  }
  const merged = await loadEventsByIds(kv, scopedIds);
  return { ok: true, data: merged.map(eventSummary) };
}

export async function listTeacherCalendarNotes(
  kv: KVNamespace,
  userId: string,
): Promise<
  | { ok: true; data: TeacherCalendarNote[] }
  | { ok: false; code: 'NOT_TEACHER' }
> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };
  const ids = (await getJson<string[]>(kv, P.teacherNotes(teacher.id))) ?? [];
  const out: TeacherCalendarNote[] = [];
  for (const id of ids) {
    const row = await getJson<TeacherCalendarNote>(kv, `${P.note}${id}`);
    if (row) out.push(row);
  }
  return { ok: true, data: out.sort((a, b) => b.date.localeCompare(a.date)) };
}

export async function createTeacherCalendarNote(
  kv: KVNamespace,
  userId: string,
  input: { date: string; note: string },
): Promise<
  | { ok: true; note: TeacherCalendarNote }
  | { ok: false; code: 'NOT_TEACHER' | 'VALIDATION'; message?: string }
> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };
  const date = parseIsoDate(input.date);
  const note = input.note.trim();
  if (!date) return { ok: false, code: 'VALIDATION', message: 'Invalid date' };
  if (!note || note.length > NOTE_MAX) {
    return { ok: false, code: 'VALIDATION', message: 'Note is required (max 2000 characters)' };
  }
  const now = new Date().toISOString();
  const row: TeacherCalendarNote = {
    id: newNoteId(),
    teacher_id: teacher.id,
    date,
    note,
    created_at: now,
    updated_at: now,
  };
  await putJson(kv, `${P.note}${row.id}`, row);
  await prependId(kv, P.teacherNotes(teacher.id), row.id);
  return { ok: true, note: row };
}

export async function updateTeacherCalendarNote(
  kv: KVNamespace,
  userId: string,
  noteId: string,
  input: { date?: string; note?: string },
): Promise<
  | { ok: true; note: TeacherCalendarNote }
  | { ok: false; code: 'NOT_TEACHER' | 'NOT_FOUND' | 'FORBIDDEN' | 'VALIDATION'; message?: string }
> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };
  const existing = await getJson<TeacherCalendarNote>(kv, `${P.note}${noteId}`);
  if (!existing) return { ok: false, code: 'NOT_FOUND' };
  if (existing.teacher_id !== teacher.id) return { ok: false, code: 'FORBIDDEN' };

  const date = input.date !== undefined ? parseIsoDate(input.date) : existing.date;
  const note = input.note !== undefined ? input.note.trim() : existing.note;
  if (!date) return { ok: false, code: 'VALIDATION', message: 'Invalid date' };
  if (!note || note.length > NOTE_MAX) {
    return { ok: false, code: 'VALIDATION', message: 'Note is required (max 2000 characters)' };
  }

  const row: TeacherCalendarNote = {
    ...existing,
    date,
    note,
    updated_at: new Date().toISOString(),
  };
  await putJson(kv, `${P.note}${row.id}`, row);
  return { ok: true, note: row };
}

export async function deleteTeacherCalendarNote(
  kv: KVNamespace,
  userId: string,
  noteId: string,
): Promise<{ ok: true } | { ok: false; code: 'NOT_TEACHER' | 'NOT_FOUND' | 'FORBIDDEN' }> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };
  const existing = await getJson<TeacherCalendarNote>(kv, `${P.note}${noteId}`);
  if (!existing) return { ok: false, code: 'NOT_FOUND' };
  if (existing.teacher_id !== teacher.id) return { ok: false, code: 'FORBIDDEN' };
  await kv.delete(`${P.note}${noteId}`);
  await removeId(kv, P.teacherNotes(teacher.id), noteId);
  return { ok: true };
}

export async function deleteCalendarEvent(
  kv: KVNamespace,
  eventId: string,
): Promise<{ ok: true } | { ok: false; code: 'NOT_FOUND' }> {
  const existing = await getJson<CalendarEvent>(kv, `${P.event}${eventId}`);
  if (!existing) return { ok: false, code: 'NOT_FOUND' };
  await deindexEvent(kv, existing);
  await kv.delete(`${P.event}${eventId}`);
  return { ok: true };
}

export { eventSummary };
