/**
 * F34 — the weekly class timetable (KV). A slot holds only the subject; the teacher comes from the
 * current teaching assignments, so a handover (F4) needs no change here.
 */
import { todayIst } from '../fees/fees-store';
import {
  findTeacherByUserId,
  getClass,
  getDivision,
  getStudent,
  getSubject,
  getTeacher,
  linkedContactStudentView,
  listClassesWithDivisions,
  listTeachingAssignments,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';

/** 1 = Monday … 7 = Sunday. */
export type Weekday = number;
export type Period = { id: string; start: string; end: string };
export type TimetableSettings = { days: Weekday[]; periods: Period[] };
export type SettingsInput = { days: Weekday[]; periods: { id?: string; start: string; end: string }[] };
export type Slot = { day: Weekday; period_id: string; subject_id: string };

export type Lesson = {
  day: Weekday;
  start: string;
  end: string;
  subject_name: string;
  teacher_name: string | null;
  class_name: string;
  division_name: string;
};

const SETTINGS = 'timetable:settings';
const divisionKey = (divisionId: string) => `timetable:division:${divisionId}`;
const DEFAULTS: TimetableSettings = { days: [1, 2, 3, 4, 5], periods: [] };

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export const getSettings = async (kv: KVNamespace) =>
  (await getJson<TimetableSettings>(kv, SETTINGS)) ?? DEFAULTS;

/** Periods keep their id when their time changes, so the lessons in them stay. */
export async function saveSettings(kv: KVNamespace, input: SettingsInput): Promise<TimetableSettings> {
  const known = new Set((await getSettings(kv)).periods.map((p) => p.id));
  const settings: TimetableSettings = {
    days: [...input.days].sort((a, b) => a - b),
    periods: input.periods.map(({ id, start, end }) => ({
      id: id && known.has(id) ? id : `per_${crypto.randomUUID().slice(0, 8)}`,
      start,
      end,
    })),
  };
  await kv.put(SETTINGS, JSON.stringify(settings));
  return settings;
}

/** Slots on a school day and in a period that still exists. */
export async function divisionSlots(kv: KVNamespace, divisionId: string, settings: TimetableSettings): Promise<Slot[]> {
  const slots = (await getJson<Slot[]>(kv, divisionKey(divisionId))) ?? [];
  const periods = new Set(settings.periods.map((p) => p.id));
  return slots.filter((s) => periods.has(s.period_id) && settings.days.includes(s.day));
}

export async function activeAssignments(kv: KVNamespace, date = todayIst()): Promise<TeachingAssignmentRecord[]> {
  return (await listTeachingAssignments(kv)).filter((a) => a.ends_on == null || a.ends_on >= date);
}

async function names(ids: string[], read: (id: string) => Promise<string | undefined>) {
  const unique = [...new Set(ids)];
  const values = await Promise.all(unique.map(read));
  return new Map(unique.map((id, i) => [id, values[i]]));
}

const subjectNames = (kv: KVNamespace, ids: string[]) => names(ids, async (id) => (await getSubject(kv, id))?.name);
const teacherNames = (kv: KVNamespace, ids: string[]) =>
  names(ids, async (id) => (await getTeacher(kv, id))?.display_name);

// --- Office ---

/**
 * One class's timetable, the subjects it can use, and when their teachers are busy in another
 * class. `busy` covers every slot, so the page can warn before anything is saved.
 */
export async function adminTimetable(kv: KVNamespace, divisionId: string) {
  if (!(await getDivision(kv, divisionId))) return null;
  const [settings, assignments, classes] = await Promise.all([
    getSettings(kv),
    activeAssignments(kv),
    listClassesWithDivisions(kv),
  ]);
  const own = assignments.filter((a) => a.division_id === divisionId);
  const slots = await divisionSlots(kv, divisionId, settings);
  const subjects = await subjectNames(kv, [...own, ...slots].map((x) => x.subject_id));
  const teachers = await teacherNames(kv, own.map((a) => a.teacher_id));

  const others = classes.flatMap((klass) =>
    klass.divisions
      .filter((division) => division.id !== divisionId)
      .map((division) => ({ id: division.id, label: `${klass.name} ${division.name}` })),
  );
  const busy = (
    await Promise.all(
      others.map(async ({ id, label }) =>
        (await divisionSlots(kv, id, settings)).flatMap((slot) => {
          const there = assignments.filter((a) => a.division_id === id && a.subject_id === slot.subject_id);
          return own
            .filter((a) => there.some((b) => b.teacher_id === a.teacher_id))
            .map((a) => ({
              day: slot.day,
              period_id: slot.period_id,
              subject_id: a.subject_id,
              teacher_name: teachers.get(a.teacher_id) ?? '',
              class_label: label,
            }));
        }),
      ),
    )
  ).flat();

  return {
    ...settings,
    subjects: [...subjects]
      .filter(([, name]) => name !== undefined)
      .map(([id, name]) => ({
        id,
        name,
        teachers: own.filter((a) => a.subject_id === id).map((a) => teachers.get(a.teacher_id) ?? ''),
      })),
    slots: slots.filter((s) => subjects.get(s.subject_id) !== undefined),
    busy,
  };
}

export async function saveTimetable(
  kv: KVNamespace,
  divisionId: string,
  slots: Slot[],
): Promise<{ ok: true } | { ok: false; code: 'NOT_FOUND' | 'VALIDATION_ERROR' }> {
  if (!(await getDivision(kv, divisionId))) return { ok: false, code: 'NOT_FOUND' };
  const settings = await getSettings(kv);
  const [current, assignments] = await Promise.all([divisionSlots(kv, divisionId, settings), activeAssignments(kv)]);
  // A subject whose teacher has left stays until the office replaces it.
  const allowed = new Set(
    [...current, ...assignments.filter((a) => a.division_id === divisionId)].map((x) => x.subject_id),
  );
  const periods = new Set(settings.periods.map((p) => p.id));
  const places = new Set(slots.map((s) => `${s.day}:${s.period_id}`));
  const valid =
    places.size === slots.length &&
    slots.every((s) => settings.days.includes(s.day) && periods.has(s.period_id) && allowed.has(s.subject_id));
  if (!valid) return { ok: false, code: 'VALIDATION_ERROR' };
  await kv.put(divisionKey(divisionId), JSON.stringify(slots));
  return { ok: true };
}

// --- Parents and teachers ---

async function lessons(
  kv: KVNamespace,
  settings: TimetableSettings,
  divisionId: string,
  assignments: TeachingAssignmentRecord[],
  onlySubjects?: Set<string>,
): Promise<Lesson[]> {
  const division = await getDivision(kv, divisionId);
  if (!division) return [];
  const slots = (await divisionSlots(kv, divisionId, settings)).filter(
    (s) => !onlySubjects || onlySubjects.has(s.subject_id),
  );
  const here = assignments.filter((a) => a.division_id === divisionId);
  const [klass, subjects, teachers] = await Promise.all([
    getClass(kv, division.class_id),
    subjectNames(kv, slots.map((s) => s.subject_id)),
    teacherNames(kv, here.map((a) => a.teacher_id)),
  ]);
  return slots.flatMap((slot) => {
    const period = settings.periods.find((p) => p.id === slot.period_id)!;
    const subject = subjects.get(slot.subject_id);
    if (subject === undefined) return [];
    const taughtBy = here.filter((a) => a.subject_id === slot.subject_id).map((a) => teachers.get(a.teacher_id));
    return {
      day: slot.day,
      start: period.start,
      end: period.end,
      subject_name: subject,
      teacher_name: [...new Set(taughtBy)].filter(Boolean).join(', ') || null,
      class_name: klass?.name ?? '',
      division_name: division.name,
    };
  });
}

const inOrder = (a: Lesson, b: Lesson) => a.day - b.day || a.start.localeCompare(b.start);

export async function childTimetable(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };
  const [settings, assignments] = await Promise.all([getSettings(kv), activeAssignments(kv)]);
  const rows = await lessons(kv, settings, student.division_id, assignments);
  return { ok: true as const, division_id: student.division_id, days: settings.days, lessons: rows.sort(inOrder) };
}

/** The teacher's own week, across every class they teach. */
export async function teacherTimetable(kv: KVNamespace, userId: string) {
  const teacher = await findTeacherByUserId(kv, userId);
  const [settings, assignments] = await Promise.all([getSettings(kv), activeAssignments(kv)]);
  const own = assignments.filter((a) => a.teacher_id === teacher?.id);
  const rows = await Promise.all(
    [...new Set(own.map((a) => a.division_id))].map((divisionId) =>
      lessons(
        kv,
        settings,
        divisionId,
        assignments,
        new Set(own.filter((a) => a.division_id === divisionId).map((a) => a.subject_id)),
      ),
    ),
  );
  return { days: settings.days, lessons: rows.flat().sort(inOrder) };
}

export const weekdayOf = (date: string): Weekday => new Date(date).getUTCDay() || 7;

/** Today in India as a weekday number. */
export const weekdayIst = (): Weekday => weekdayOf(todayIst());
