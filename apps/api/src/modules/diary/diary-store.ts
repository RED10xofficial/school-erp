/**
 * F55 — the class diary: what was done in a lesson, and what to bring to school on a day (KV).
 * Each subject and day has a record of its own, because several teachers of a class write at the
 * same time and KV has no transactions.
 */
import { addDays, datedRows } from '../../lib/dated-keys';
import { getTodayStatusForStudent } from '../attendance/attendance-store';
import { schoolHolidays } from '../calendar/calendar-store';
import { nowIst, todayIst } from '../fees/fees-store';
import { childHomework, ownAssignment, teacherClasses } from '../homework/homework-store';
import { istDate, presentSince } from '../roster/placements';
import {
  findClassTeacherForTeacher,
  findTeacherByUserId,
  getClass,
  getDivision,
  getStudent,
  getSubject,
  linkedContactStudentView,
  listStudentsInDivision,
  type StudentRecord,
} from '../roster/roster-store';
import { getSettings, weekdayOf } from '../timetable/timetable-store';

export const DIARY_KINDS = ['taught', 'bring'] as const;
export type DiaryKind = (typeof DIARY_KINDS)[number];

/** In place of a subject: from the class teacher, to the whole class. */
export const CLASS_NOTE = 'class';
/** `at` is when it was last changed. */
type Entry = { date: string; subject_id: string; text: string; at: string };

export const DAYS_BACK = 14;
export const DAYS_AHEAD = 14;
const DAY_S = 24 * 60 * 60;
/** A lesson stays for the school year; what to bring is of no use after its day. */
const KEEP_S: Record<DiaryKind, number> = { taught: 400 * DAY_S, bring: 45 * DAY_S };
/** Alerts go out from this time on the evening before. */
const REMIND_FROM = '18:00';
/** What to bring this morning is of no use on the home page after this time. */
const MORNING_OVER = '10:00';

const prefixOf = (kind: DiaryKind, divisionId: string) => `diary:${kind}:${divisionId}:`;
const keyOf = (kind: DiaryKind, divisionId: string, date: string, subjectId: string) =>
  `${prefixOf(kind, divisionId)}${date}:${subjectId}`;
/** Classes whose families are still to be told, by the day the things are needed. */
const remindPrefix = (date: string) => `diary:remind:${date}:`;

async function readEntry(kv: KVNamespace, kind: DiaryKind, divisionId: string, date: string, subjectId: string) {
  const raw = await kv.get(keyOf(kind, divisionId, date, subjectId));
  return raw ? (JSON.parse(raw) as Entry) : null;
}

const range = (from: string, days: number) => Array.from({ length: days }, (_, i) => addDays(from, i));

// --- Teacher ---

type Place = { division_id: string; subject_id: string };

async function classTeacherOf(kv: KVNamespace, userId: string) {
  const teacher = await findTeacherByUserId(kv, userId);
  return teacher ? findClassTeacherForTeacher(kv, teacher.id) : null;
}

/** `placeId` is a teaching assignment, or `class` for the class teacher's own class. */
async function ownPlace(kv: KVNamespace, userId: string, placeId: string): Promise<Place | null> {
  if (placeId !== CLASS_NOTE) return ownAssignment(kv, userId, placeId);
  const own = await classTeacherOf(kv, userId);
  return own && { division_id: own.division_id, subject_id: CLASS_NOTE };
}

/** The teacher's classes, and whether each has something written about today. */
export async function diaryPlaces(kv: KVNamespace, userId: string) {
  const [classes, own] = await Promise.all([teacherClasses(kv, userId), classTeacherOf(kv, userId)]);
  const places = classes.map((c) => ({ ...c, id: c.assignment_id }));
  const ownClass =
    own &&
    (await Promise.all([getClass(kv, own.class_id), getDivision(kv, own.division_id)]).then(([klass, division]) => ({
      id: CLASS_NOTE,
      class_name: klass?.name ?? '',
      division_name: division?.name ?? '',
      subject_name: null,
    })));
  return Promise.all(
    [...(ownClass ? [ownClass] : []), ...places].map(async ({ id, class_name, division_name, subject_name }) => {
      const place = await ownPlace(kv, userId, id);
      const today = place && (await readEntry(kv, 'taught', place.division_id, todayIst(), place.subject_id));
      return { id, class_name, division_name, subject_name, written_today: today !== null };
    }),
  );
}

async function nextSchoolDay(kv: KVNamespace, today: string): Promise<string> {
  const [{ days }, isHoliday] = await Promise.all([getSettings(kv), schoolHolidays(kv)]);
  return range(addDays(today, 1), DAYS_AHEAD).find((d) => days.includes(weekdayOf(d)) && !isHoliday(d)) ?? addDays(today, 1);
}

export async function teacherDiary(kv: KVNamespace, userId: string, placeId: string) {
  const place = await ownPlace(kv, userId, placeId);
  if (!place) return { ok: false as const, code: 'NOT_ASSIGNED' as const };
  const today = todayIst();
  const first = addDays(today, -DAYS_BACK);
  const read = async (kind: DiaryKind, dates: string[]) => {
    const rows = await Promise.all(dates.map((d) => readEntry(kv, kind, place.division_id, d, place.subject_id)));
    return rows.flatMap((r) => (r ? [{ date: r.date, text: r.text }] : []));
  };
  const [taught, bring, next_school_day] = await Promise.all([
    read('taught', range(first, DAYS_BACK + 1).reverse()),
    read('bring', range(addDays(today, 1), DAYS_AHEAD)),
    nextSchoolDay(kv, today),
  ]);
  return {
    ok: true as const,
    data: { today, tomorrow: addDays(today, 1), first_day: first, last_day: addDays(today, DAYS_AHEAD), next_school_day, taught, bring },
  };
}

type SaveFailure = { ok: false; code: 'NOT_ASSIGNED' | 'BAD_DATE' | 'NO_SCHOOL' };

/** Writes one entry, or removes it when the text is empty. */
export async function saveDiary(
  kv: KVNamespace,
  userId: string,
  placeId: string,
  kind: DiaryKind,
  date: string,
  text: string,
): Promise<{ ok: true } | SaveFailure> {
  const place = await ownPlace(kv, userId, placeId);
  if (!place) return { ok: false, code: 'NOT_ASSIGNED' };
  const today = todayIst();
  const inRange =
    kind === 'taught' ? date <= today && date >= addDays(today, -DAYS_BACK) : date > today && date <= addDays(today, DAYS_AHEAD);
  if (!inRange) return { ok: false, code: 'BAD_DATE' };
  const { division_id, subject_id } = place;
  const key = keyOf(kind, division_id, date, subject_id);
  if (!text) {
    await kv.delete(key);
    return { ok: true };
  }
  const isNew = !(await kv.get(key));
  // Also some Saturdays are school days, so only a Sunday or a holiday is refused.
  if (kind === 'bring' && (weekdayOf(date) === 7 || (await schoolHolidays(kv))(date))) return { ok: false, code: 'NO_SCHOOL' };
  const entry: Entry = { date, subject_id, text, at: new Date().toISOString() };
  await kv.put(key, JSON.stringify(entry), { expirationTtl: KEEP_S[kind] });
  // A corrected text does not alert the families again.
  if (kind === 'bring' && isNew) {
    await kv.put(`${remindPrefix(date)}${division_id}`, '1', { expirationTtl: KEEP_S.bring });
  }
  return { ok: true };
}

// --- Parent ---

/** What the child's present class was told, not last year's children of that class (F41). */
async function entriesOf(kv: KVNamespace, student: StudentRecord, kind: DiaryKind, from: string, to: string) {
  const since = presentSince(student);
  const rows = await datedRows<Entry>(kv, prefixOf(kind, student.division_id), from, to);
  const own = rows.filter((r) => r.date > since && istDate(r.at) > since);
  const ids = [...new Set(own.map((r) => r.subject_id))].filter((id) => id !== CLASS_NOTE);
  const names = new Map(await Promise.all(ids.map(async (id) => [id, (await getSubject(kv, id))?.name ?? ''] as const)));
  return own
    .map((r) => ({ date: r.date, subject_name: names.get(r.subject_id) ?? null, text: r.text }))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.subject_name ?? '').localeCompare(b.subject_name ?? ''));
}

/** For the home page, soonest first. The caller has checked the link to the child. */
export async function thingsToBring(kv: KVNamespace, studentId: string, days: number) {
  const student = await getStudent(kv, studentId);
  if (!student) return [];
  const [today, time] = nowIst().split('T') as [string, string];
  return entriesOf(kv, student, 'bring', time < MORNING_OVER ? today : addDays(today, 1), addDays(today, days));
}

/** One card for each day with lessons or new homework, newest first, and what to bring from today on. */
export async function childDiary(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };
  const today = todayIst();
  const first = addDays(today, -DAYS_BACK);
  const [bring, taught, homework] = await Promise.all([
    entriesOf(kv, student, 'bring', today, addDays(today, DAYS_AHEAD)),
    entriesOf(kv, student, 'taught', first, today),
    childHomework(kv, userId, studentId),
  ]);
  const given = (homework.ok ? homework.data : []).map((h) => ({ ...h, date: istDate(h.created_at) }));
  const dates = [...new Set([...taught, ...given].map((r) => r.date))].filter((d) => d >= first).sort().reverse();
  const days = await Promise.all(
    dates.map(async (date) => {
      const { status } = await getTodayStatusForStudent(kv, student, date);
      return {
        date,
        // So that the family of a child who was ill sees what to catch up on.
        away: status === 'absent' || status === 'leave',
        taught: taught.filter((r) => r.date === date).map(({ subject_name, text }) => ({ subject_name, text })),
        homework: given
          .filter((h) => h.date === date)
          .map(({ id, title, subject_name, due_on }) => ({ id, title, subject_name, due_on })),
      };
    }),
  );
  return { ok: true as const, data: { today, bring, days } };
}

// --- Evening alert ---

/**
 * One class whose families should hear this evening that something is needed tomorrow, or null.
 * It is taken off the list first, so that a failure later never alerts them twice.
 */
export async function nextClassToRemind(kv: KVNamespace): Promise<string[] | null> {
  const [today, time] = nowIst().split('T') as [string, string];
  if (time < REMIND_FROM) return null;
  const tomorrow = addDays(today, 1);
  const prefix = remindPrefix(tomorrow);
  const [first] = (await kv.list({ prefix, limit: 1 })).keys;
  if (!first) return null;
  await kv.delete(first.name);
  const divisionId = first.name.slice(prefix.length);
  // The teacher may have removed it again, or the day may have become a holiday.
  const [rows, isHoliday] = await Promise.all([
    datedRows<Entry>(kv, prefixOf('bring', divisionId), tomorrow, tomorrow),
    schoolHolidays(kv),
  ]);
  if (rows.length === 0 || isHoliday(tomorrow)) return [];
  return (await listStudentsInDivision(kv, divisionId)).map((s) => s.id);
}
