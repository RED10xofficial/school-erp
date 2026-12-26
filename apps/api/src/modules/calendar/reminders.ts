/**
 * F58 — reminders to families in the late afternoon before an event, a booked meeting, or the last
 * day to answer the school or send a document.
 *
 * Ordinary alerts wait on Sundays and holidays, so a reminder for a Monday would come on the Monday
 * itself. It goes out on the last school day before instead. Every half hour the list for the day is
 * made again, so that something added late is still told; one child hears of each kind once a day.
 */
import { addDays } from '../../lib/dated-keys';
import { offersDueOn } from '../bus/bus-store';
import { documentsDueOn } from '../documents/document-store';
import { nowIst } from '../fees/fees-store';
import { bookedOn } from '../meetings/meetings-store';
import { restDays } from '../push/quiet-hours';
import { listAllStudents } from '../roster/roster-store';
import { listAdminCalendarEvents, occursOn } from './calendar-store';
import { answersFor, isFor, isAsked } from './event-replies';

export type Reminder = 'event_soon' | 'meeting_soon' | 'answer_soon' | 'document_soon' | 'bus_offer_soon';
type Batch = { reminder: Reminder; student_ids: string[] };
type Day = {
  queue: Batch[];
  /** Children who are or were in the queue today. */
  done: Partial<Record<Reminder, string[]>>;
};
/** Parents already told, so that one with several children gets one alert. */
type Told = Partial<Record<Reminder, string[]>>;

const FROM = '16:00';
const UNTIL = '20:30';
const EVERY_MIN = 30;
/** Children in one run, to stay below the KV limit. */
const BATCH = 40;
/** Before a longer holiday the reminder comes on the day before, whatever day that is. */
const MAX_DAYS_BEFORE = 7;

/** Three keys, as KV takes one write a second for each. `made` is HH:MM of the last time the list was made. */
const keyOf = (part: 'made' | 'day' | 'told', date: string) => `remind:${part}:${date}`;
const save = (kv: KVNamespace, key: string, value: unknown) =>
  kv.put(key, JSON.stringify(value), { expirationTtl: 24 * 60 * 60 });
async function read<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** The day on which families are reminded of something on `date`. */
export function reminderDay(date: string, isRestDay: (date: string) => boolean): string {
  for (let back = 1; back <= MAX_DAYS_BEFORE; back += 1) {
    if (!isRestDay(addDays(date, -back))) return addDays(date, -back);
  }
  return addDays(date, -1);
}

async function daysToRemindOf(kv: KVNamespace, today: string): Promise<string[]> {
  const isRestDay = await restDays(kv);
  const ahead = Array.from({ length: MAX_DAYS_BEFORE }, (_, i) => addDays(today, i + 1));
  return ahead.filter((date) => reminderDay(date, isRestDay) === today);
}

async function dueToday(kv: KVNamespace, today: string): Promise<Record<Reminder, Set<string>>> {
  const due: Record<Reminder, Set<string>> = {
    answer_soon: new Set(),
    document_soon: new Set(),
    bus_offer_soon: new Set(),
    meeting_soon: new Set(),
    event_soon: new Set(),
  };
  const days = await daysToRemindOf(kv, today);
  if (days.length === 0) return due;
  const [events, booked, missing, offers] = await Promise.all([
    listAdminCalendarEvents(kv),
    bookedOn(kv, days),
    documentsDueOn(kv, days),
    offersDueOn(kv, days),
  ]);
  offers.forEach((id) => due.bus_offer_soon.add(id));
  booked.forEach((id) => due.meeting_soon.add(id));
  missing.forEach((id) => due.document_soon.add(id));

  const wanted = events.filter((e) => e.published && !e.cancelled && e.kind === 'event');
  const starts = (e: (typeof wanted)[number]) =>
    // Every week would be too much.
    e.recurrence !== 'weekly' && days.some((d) => occursOn(e, d) && !occursOn(e, addDays(d, -1)));
  const soon = wanted.filter((e) => starts(e) || (e.question && days.includes(e.question.answer_by)));
  if (soon.length === 0) return due;
  const students = await listAllStudents(kv);
  for (const event of soon) {
    const answers = event.question ? await answersFor(kv, event) : new Map<string, 'yes' | 'no'>();
    const lastDay = !!event.question && days.includes(event.question.answer_by);
    for (const student of students) {
      if (lastDay && isAsked(event, student) && !answers.has(student.id)) due.answer_soon.add(student.id);
      // A family that said no is not coming.
      else if (starts(event) && isFor(event, student) && answers.get(student.id) !== 'no') due.event_soon.add(student.id);
    }
  }
  return due;
}

/** Adds to the queue whoever became due since the last time. */
async function makeList(kv: KVNamespace, today: string, day: Day): Promise<void> {
  let added = false;
  for (const [name, ids] of Object.entries(await dueToday(kv, today))) {
    const reminder = name as Reminder;
    const done = new Set(day.done[reminder]);
    const fresh = [...ids].filter((id) => !done.has(id));
    day.done[reminder] = [...done, ...fresh];
    for (let i = 0; i < fresh.length; i += BATCH) day.queue.push({ reminder, student_ids: fresh.slice(i, i + BATCH) });
    added ||= fresh.length > 0;
  }
  if (added) await save(kv, keyOf('day', today), day);
}

/**
 * One run in the late afternoon: makes the list, or sends one part of it. False when there was
 * nothing to do. A part is taken off the list first, so a failure never alerts anyone twice.
 */
export async function runReminders(
  kv: KVNamespace,
  send: (reminder: Reminder, studentIds: string[], told: Set<string>) => Promise<void>,
): Promise<boolean> {
  const [today, time] = nowIst().split('T') as [string, string];
  if (time < FROM || time >= '21:00') return false;
  const day = (await read<Day>(kv, keyOf('day', today))) ?? { queue: [], done: {} };
  const batch = day.queue.shift();
  if (batch) {
    await save(kv, keyOf('day', today), day);
    const all = (await read<Told>(kv, keyOf('told', today))) ?? {};
    const told = new Set(all[batch.reminder]);
    await send(batch.reminder, batch.student_ids, told);
    await save(kv, keyOf('told', today), { ...all, [batch.reminder]: [...told] });
    return true;
  }
  const made = (await read<string>(kv, keyOf('made', today))) ?? '00:00';
  if (time > UNTIL || minutes(time) - minutes(made) < EVERY_MIN) return false;
  // First, so that a failure below is tried again only at the next half hour.
  await save(kv, keyOf('made', today), time);
  // Sent from the next run on: reading everything uses up this one.
  await makeList(kv, today, day);
  return true;
}
