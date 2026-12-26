/**
 * F43 — questions on calendar events ("Will you come?", "May your child take part?"), the families'
 * answers, and moving or cancelling an event.
 *
 * One key per event and child, so a whole class answering at once never writes to the same key. An
 * answer holds the dates it was given for: after the event is moved it no longer counts, because a
 * permission for one day is not a permission for another. Answers end a year after the event.
 */
import { withKeyLock } from '../../lib/key-lock';
import { resolveTeacherContext } from '../attendance/attendance-store';
import type { PrintLanguage } from '../exams/report-card-html';
import { schoolHeader } from '../exams/report-card-store';
import { schoolNow, todayIst } from '../fees/fees-store';
import { dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import {
  findLinkedContactByUserId,
  getClass,
  getStudent,
  linkedContactStudentView,
  listAllStudents,
  listClassesWithDivisions,
  type StudentRecord,
} from '../roster/roster-store';
import {
  eventSummary,
  getCalendarEvent,
  listLinkedContactCalendarEvents,
  parseIsoDate,
  putCalendarEvent,
  type CalendarEvent,
  type EventQuestion,
} from './calendar-store';
import { eventRepliesHtml } from './event-replies-html';

export type Answer = 'yes' | 'no';
/** Also kept as KV metadata, so all answers of an event are read with one list. */
type Reply = { answer: Answer; at: string; user_id: string; name: string; start_date: string; end_date: string };
export type QuestionInput = { kind: EventQuestion['kind']; answer_by: string; class_ids: string[] | null };

const KEPT_MS = 365 * 24 * 60 * 60 * 1000;
const NOTE_MAX = 500;
const eventKeys = (eventId: string) => `calendar:reply:${eventId}:`;
const replyKey = (eventId: string, studentId: string) => `${eventKeys(eventId)}${studentId}`;
/** The events a child has an answer for; needed to erase them (F31). */
const childKey = (studentId: string) => `calendar:child-replies:${studentId}`;

const read = async <T>(kv: KVNamespace, key: string): Promise<T | null> => {
  const raw = await kv.get(key, { type: 'text' });
  return raw ? (JSON.parse(raw) as T) : null;
};

type Dates = Pick<CalendarEvent, 'start_date' | 'end_date'>;
const sameDates = (a: Dates, b: Dates) => a.start_date === b.start_date && a.end_date === b.end_date;

export function isFor(event: CalendarEvent, student: StudentRecord): boolean {
  if (student.status !== 'active') return false;
  if (event.scope === 'division') return student.division_id === event.division_id;
  if (event.scope === 'class') return student.class_id === event.class_id;
  return true;
}

export function isAsked(event: CalendarEvent, student: StudentRecord): boolean {
  const classes = event.question?.class_ids;
  return !!event.question && isFor(event, student) && (!classes || classes.includes(student.class_id));
}

/** Whom an alert about the event goes to: those who were asked, or else everyone it is for. */
export async function eventStudentIds(kv: KVNamespace, event: CalendarEvent): Promise<string[]> {
  const concerned = event.question ? isAsked : isFor;
  return (await listAllStudents(kv)).filter((s) => concerned(event, s)).map((s) => s.id);
}

const takesAnswers = (event: CalendarEvent) =>
  !!event.question && !event.cancelled && event.question.answer_by >= todayIst();

// --- Office ---

type QuestionFailure = 'NOT_FOR_THIS_EVENT' | 'BAD_ANSWER_BY' | 'BAD_CLASSES';

/** Null when the question fits the event. */
export async function questionProblem(
  kv: KVNamespace,
  event: Dates & { kind?: string; recurrence?: string; scope: string },
  question: QuestionInput,
): Promise<QuestionFailure | null> {
  if (event.kind === 'holiday' || (event.recurrence ?? 'none') !== 'none') return 'NOT_FOR_THIS_EVENT';
  const day = parseIsoDate(question.answer_by);
  if (!day || day < todayIst() || day > event.start_date) return 'BAD_ANSWER_BY';
  if (question.class_ids) {
    if (event.scope !== 'school' || question.class_ids.length === 0) return 'BAD_CLASSES';
    const found = await Promise.all(question.class_ids.map((id) => getClass(kv, id)));
    if (found.some((klass) => !klass)) return 'BAD_CLASSES';
  }
  return null;
}

async function hasReplies(kv: KVNamespace, eventId: string): Promise<boolean> {
  return (await kv.list({ prefix: eventKeys(eventId), limit: 1 })).keys.length > 0;
}

type ChangeFailure = QuestionFailure | 'NOT_FOUND' | 'CANCELLED' | 'OVER' | 'RECURRING' | 'BAD_DATES' | 'HAS_REPLIES' | 'BAD_NOTE';
type Change = { ok: true; event: CalendarEvent; alert: 'event_question' | 'event_changed' | null } | { ok: false; code: ChangeFailure };

/** Moves an event, asks a question about it, or changes the last day to answer and who is asked. */
export function changeEvent(
  kv: KVNamespace,
  id: string,
  input: Dates & { question: QuestionInput | null },
): Promise<Change> {
  return withKeyLock(`calendar:event:${id}`, async (): Promise<Change> => {
    const event = await getCalendarEvent(kv, id);
    if (!event) return { ok: false, code: 'NOT_FOUND' };
    if (event.cancelled) return { ok: false, code: 'CANCELLED' };
    if (event.recurrence !== 'none') return { ok: false, code: 'RECURRING' };
    if (event.end_date < todayIst()) return { ok: false, code: 'OVER' };

    const dates = { start_date: input.start_date, end_date: input.end_date };
    const moved = !sameDates(event, dates);
    if (moved) {
      const start = parseIsoDate(dates.start_date);
      const end = parseIsoDate(dates.end_date);
      if (!start || !end || start > end || start < todayIst()) return { ok: false, code: 'BAD_DATES' };
    }
    // A question that was asked stays; the event can be cancelled instead.
    const question = input.question ?? event.question;
    if (question) {
      const same = JSON.stringify(question) === JSON.stringify(event.question);
      if (moved || !same) {
        const problem = await questionProblem(kv, { ...event, ...dates }, question);
        if (problem) return { ok: false, code: problem };
      }
      if (event.question && question.kind !== event.question.kind && (await hasReplies(kv, id))) {
        return { ok: false, code: 'HAS_REPLIES' };
      }
    }
    const next: CalendarEvent = {
      ...event,
      ...dates,
      question: question && { kind: question.kind, answer_by: question.answer_by, class_ids: question.class_ids },
      moved_from: moved ? { start_date: event.start_date, end_date: event.end_date } : event.moved_from,
    };
    await putCalendarEvent(kv, next);
    return { ok: true, event: next, alert: moved ? 'event_changed' : question && !event.question ? 'event_question' : null };
  });
}

/** The event stays on the calendar, marked as cancelled. */
export function cancelEvent(kv: KVNamespace, id: string, note: string): Promise<Change> {
  return withKeyLock(`calendar:event:${id}`, async (): Promise<Change> => {
    const event = await getCalendarEvent(kv, id);
    if (!event) return { ok: false, code: 'NOT_FOUND' };
    if (event.cancelled) return { ok: false, code: 'CANCELLED' };
    if (event.recurrence === 'none' && event.end_date < todayIst()) return { ok: false, code: 'OVER' };
    if (note.length > NOTE_MAX) return { ok: false, code: 'BAD_NOTE' };
    const next = { ...event, cancelled: { at: schoolNow().toISOString(), note } };
    await putCalendarEvent(kv, next);
    return { ok: true, event: next, alert: 'event_changed' };
  });
}

/** An event that families have answered can only be cancelled, so they learn of it. */
export const mayDelete = async (kv: KVNamespace, id: string) => !(await hasReplies(kv, id));

// --- Family ---

/** The child's calendar, with what the family is asked and what it answered. */
export async function childCalendar(kv: KVNamespace, userId: string, studentId: string | null | undefined) {
  const list = await listLinkedContactCalendarEvents(kv, userId, studentId);
  if (!list.ok) return list;
  const student = (await getStudent(kv, studentId!))!;
  const data = await Promise.all(
    list.data.map(async (event) => {
      if (!event.question || !isAsked(event, student)) return { ...eventSummary(event), question: null };
      const { kind, answer_by } = event.question;
      const reply = await read<Reply>(kv, replyKey(event.id, student.id));
      return {
        ...eventSummary(event),
        question: {
          kind,
          answer_by,
          open: takesAnswers(event),
          reply: reply && {
            answer: reply.answer,
            at: reply.at,
            mine: reply.user_id === userId,
            /** Given before the event was moved, so it has to be given again. */
            outdated: !sameDates(reply, event),
          },
        },
      };
    }),
  );
  return { ok: true as const, data };
}

type ReplyFailure = 'NOT_SET' | 'FROZEN' | 'NOT_LINKED' | 'NOT_FOUND' | 'CLOSED' | 'CHANGED';

/** Either guardian may answer, and change the answer until the last day. The latest one counts. */
export async function saveReply(
  kv: KVNamespace,
  userId: string,
  studentId: string | null | undefined,
  eventId: string,
  /** With the question and dates on the parent's screen, which may be older than the event. */
  input: Dates & { answer: Answer; kind: EventQuestion['kind'] },
): Promise<{ ok: true; event: CalendarEvent; student_id: string } | { ok: false; code: ReplyFailure }> {
  if (!studentId) return { ok: false, code: 'NOT_SET' };
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return { ok: false, code: access.code };
  const [student, contact, event] = await Promise.all([
    getStudent(kv, studentId),
    findLinkedContactByUserId(kv, userId),
    getCalendarEvent(kv, eventId),
  ]);
  if (!student || !contact || !event?.published || !isAsked(event, student)) return { ok: false, code: 'NOT_FOUND' };
  if (!sameDates(event, input) || input.kind !== event.question!.kind) return { ok: false, code: 'CHANGED' };
  if (!takesAnswers(event)) return { ok: false, code: 'CLOSED' };

  // The index first: an answer without it would not be found when the child's records are erased.
  await withKeyLock(childKey(studentId), async () => {
    const ids = (await read<string[]>(kv, childKey(studentId))) ?? [];
    if (!ids.includes(eventId)) await kv.put(childKey(studentId), JSON.stringify([...ids, eventId]));
  });
  const reply: Reply = {
    answer: input.answer,
    at: schoolNow().toISOString(),
    user_id: userId,
    name: contact.display_name.slice(0, 100),
    start_date: event.start_date,
    end_date: event.end_date,
  };
  await kv.put(replyKey(eventId, studentId), JSON.stringify(reply), {
    metadata: reply,
    expiration: Math.ceil((Date.parse(event.end_date) + KEPT_MS) / 1000),
  });
  return { ok: true, event, student_id: studentId };
}

// --- Who answered ---

export type ReplyRow = {
  student_id: string;
  name: string;
  admission_no: string;
  class_label: string;
  answer: Answer | null;
  answered_by: string | null;
  answered_at: string | null;
  /** Answered before the event was moved and not since. */
  outdated: boolean;
  /** The family cannot open the app for this child. */
  paused: boolean;
};

async function listReplies(kv: KVNamespace, eventId: string): Promise<Map<string, Reply>> {
  const prefix = eventKeys(eventId);
  const out = new Map<string, Reply>();
  let cursor: string | undefined;
  do {
    const page = await kv.list<Reply>({ prefix, cursor });
    for (const { name, metadata } of page.keys) if (metadata) out.set(name.slice(prefix.length), metadata);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/** F58 — the answers that count now: not those given before the event was moved. */
export async function answersFor(kv: KVNamespace, event: CalendarEvent): Promise<Map<string, Answer>> {
  const replies = await listReplies(kv, event.id);
  return new Map([...replies].flatMap(([id, r]) => (sameDates(r, event) ? [[id, r.answer] as const] : [])));
}

type Report = { event: ReturnType<typeof eventSummary>; expired: boolean; rows: ReplyRow[] };

/** Null when there is no such question. `divisionId` keeps it to one class. */
async function replyReport(kv: KVNamespace, eventId: string, divisionId?: string): Promise<Report | null> {
  const event = await getCalendarEvent(kv, eventId);
  if (!event?.question) return null;
  const [students, classes, replies] = await Promise.all([
    listAllStudents(kv),
    listClassesWithDivisions(kv),
    listReplies(kv, eventId),
  ]);
  const labels = new Map(classes.flatMap((c) => c.divisions.map((d) => [d.id, `${c.name} ${d.name}`] as const)));
  const rows = students
    .filter((s) => isAsked(event, s) && (!divisionId || s.division_id === divisionId))
    .map((s): ReplyRow => {
      const reply = replies.get(s.id);
      const outdated = !!reply && !sameDates(reply, event);
      const valid = outdated ? undefined : reply;
      return {
        student_id: s.id,
        name: s.name,
        admission_no: s.admission_no,
        class_label: labels.get(s.division_id) ?? '',
        answer: valid?.answer ?? null,
        answered_by: valid?.name ?? null,
        answered_at: valid?.at ?? null,
        outdated,
        paused: s.frozen === true,
      };
    })
    .sort((a, b) => a.class_label.localeCompare(b.class_label, 'en', { numeric: true }) || a.name.localeCompare(b.name));
  if (divisionId && rows.length === 0) return null;
  const expired = Date.parse(event.end_date) + KEPT_MS < schoolNow().getTime();
  return { event: eventSummary(event), expired, rows };
}

export const officeReplies = (kv: KVNamespace, eventId: string) => replyReport(kv, eventId);

/** The class teacher sees the own class only. */
export async function classReplies(kv: KVNamespace, userId: string, eventId: string): Promise<Report | null> {
  const ctx = await resolveTeacherContext(kv, userId);
  return ctx.ok ? replyReport(kv, eventId, ctx.classTeacher.division_id) : null;
}

/** Whether this teacher's class is asked, for the button on the event. */
export async function withClassAsked(kv: KVNamespace, userId: string, events: ReturnType<typeof eventSummary>[]) {
  const ctx = events.some((e) => e.question) ? await resolveTeacherContext(kv, userId) : null;
  const own = ctx?.ok ? ctx.classTeacher : null;
  return events.map((event) => ({
    ...event,
    class_asked:
      !!own &&
      !!event.question &&
      (event.scope !== 'school' || !event.question.class_ids || event.question.class_ids.includes(own.class_id)),
  }));
}

export const repliesPage = async (kv: KVNamespace, report: Report, language: PrintLanguage) =>
  eventRepliesHtml(report.event, report.rows, await schoolHeader(kv), language);

// --- Erasure (F31) ---

export async function eraseStudentReplies(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(3)) return { deleted: 0, complete: false };
  const ids = (await read<string[]>(kv, childKey(studentId))) ?? [];
  const done: string[] = [];
  for (const id of ids) {
    if (!budget.take(1)) break;
    await kv.delete(replyKey(id, studentId));
    done.push(id);
  }
  const complete = done.length === ids.length;
  if (complete) await kv.delete(childKey(studentId));
  else await dropFromIndex(kv, childKey(studentId), done);
  return { deleted: done.length, complete };
}
