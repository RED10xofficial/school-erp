/** F48 — what a family needs to know about one child today and in the coming days. */
import { addDays } from '../../lib/dated-keys';
import { busToday } from '../bus/trip-store';
import { listLinkedContactCalendarEvents, occursOn, schoolHolidays } from '../calendar/calendar-store';
import { thingsToBring } from '../diary/diary-store';
import { documentsToSend } from '../documents/document-store';
import { daysOverdue, listStudentDues, nowIst, remainingPaise, todayIst } from '../fees/fees-store';
import { childHomework } from '../homework/homework-store';
import { childMeetings } from '../meetings/meetings-store';
import { linkedContactStudentView } from '../roster/roster-store';
import { childInbox } from './inbox-store';

const DAYS_AHEAD = 7;
const FEE_DAYS_AHEAD = 14;
const MAX_ROWS = 3;

async function homeworkToDo(kv: KVNamespace, userId: string, studentId: string, today: string) {
  const list = await childHomework(kv, userId, studentId);
  // Soonest first. Late work is left out: marking it as done is the family's choice.
  const open = (list.ok ? list.data : []).filter((h) => h.due_on >= today && h.status !== 'done');
  return {
    count: open.length,
    items: open.slice(0, MAX_ROWS).map(({ id, title, subject_name, due_on }) => ({ id, title, subject_name, due_on })),
  };
}

async function comingEvents(kv: KVNamespace, userId: string, studentId: string, today: string) {
  const list = await listLinkedContactCalendarEvents(kv, userId, studentId);
  const events = (list.ok ? list.data : []).filter((e) => !e.cancelled);
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i));
  return events
    .flatMap((e) => {
      const date = days.find((day) => occursOn(e, day));
      return date ? [{ id: e.id, title: e.title, date, kind: e.kind }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
    .slice(0, MAX_ROWS);
}

async function bookedMeetings(kv: KVNamespace, userId: string, studentId: string, today: string) {
  const list = await childMeetings(kv, userId, studentId);
  const now = nowIst();
  return (list.ok ? list.data : [])
    .filter((m) => m.status === 'open' && m.date < addDays(today, DAYS_AHEAD))
    .flatMap((m) =>
      m.teachers.flatMap(({ teacher_id, name, booking }) =>
        booking && `${m.date}T${booking.time}` >= now
          ? [{ id: `${m.id}:${teacher_id}`, teacher_name: name, date: m.date, time: booking.time }]
          : [],
      ),
    )
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
    .slice(0, MAX_ROWS);
}

/** Fees that are late, have no last day, or are due soon. Null when there are none. */
async function feesDue(kv: KVNamespace, studentId: string, today: string) {
  const soon = addDays(today, FEE_DAYS_AHEAD);
  const due = (await listStudentDues(kv, studentId)).filter(
    (d) => remainingPaise(d) > 0 && (!d.due_date || d.due_date <= soon),
  );
  if (due.length === 0) return null;
  return {
    amount_paise: due.reduce((sum, d) => sum + remainingPaise(d), 0),
    overdue_paise: due.filter((d) => daysOverdue(d) > 0).reduce((sum, d) => sum + remainingPaise(d), 0),
    due_on: due.flatMap((d) => d.due_date ?? []).sort()[0] ?? null,
  };
}

/** The bus is left out on days without school, unless it is running or something is wrong. */
async function busRow(kv: KVNamespace, studentId: string, today: string) {
  const bus = await busToday(kv, studentId);
  if (!bus) return null;
  const isSunday = new Date(today).getUTCDay() === 0;
  const dayOff = isSunday || (await schoolHolidays(kv))(today);
  return dayOff && !bus.trip && bus.service_status === 'normal' ? null : bus;
}

export async function childToday(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const today = todayIst();
  const [bring, homework, bus, events, meetings, fees, documents, inbox] = await Promise.all([
    thingsToBring(kv, studentId, DAYS_AHEAD),
    homeworkToDo(kv, userId, studentId, today),
    busRow(kv, studentId, today),
    comingEvents(kv, userId, studentId, today),
    bookedMeetings(kv, userId, studentId, today),
    feesDue(kv, studentId, today),
    documentsToSend(kv, studentId),
    childInbox(kv, userId, studentId),
  ]);
  return {
    ok: true as const,
    data: { today, bring: bring.slice(0, MAX_ROWS), homework, bus, events, meetings, fees, documents, new_count: inbox.ok ? inbox.items.filter((i) => i.is_new).length : 0 },
  };
}
