/**
 * F36 — children whose attendance since the start of the school year is below the school's limit.
 * The status of every mark is in the KV list metadata, so a class is counted without reading each mark.
 */
import { schoolYearStart } from '../../lib/school-year';
import { todayIst } from '../fees/fees-store';
import { getStudent, listClassesWithDivisions, listStudentsInDivision, type StudentRecord } from '../roster/roster-store';
import { MARK_PREFIX, presentShare, resolveTeacherContext, type AttendanceStatus, type MarkMetadata } from './attendance-store';

const LIMIT_KEY = 'attendance:low-limit';
/** One absence in the first week must not flag a child. */
export const MIN_MARKED_DAYS = 10;
/** Classes counted together, to stay within the requests a Worker may have open. */
const CHUNK = 5;

/** Half a day of approved leave makes `present` a half (F49). */
type Count = { present: number; marked: number };
/** `percent` is rounded as on the parent's home, but a flagged child never shows the limit itself. */
export type AttendanceCount = Count & { percent: number };

/** Null: the school has not switched the warning on. */
export async function getLowLimit(kv: KVNamespace): Promise<number | null> {
  const raw = await kv.get(LIMIT_KEY);
  return raw ? Number(raw) : null;
}

export async function setLowLimit(kv: KVNamespace, percent: number | null): Promise<void> {
  if (percent === null) await kv.delete(LIMIT_KEY);
  else await kv.put(LIMIT_KEY, String(percent));
}

function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let [year, month] = from.split('-').map(Number) as [number, number];
  for (;;) {
    const value = `${year}-${String(month).padStart(2, '0')}`;
    if (value > to.slice(0, 7)) return months;
    months.push(value);
    month += 1;
    if (month > 12) [year, month] = [year + 1, 1];
  }
}

async function countMarks(kv: KVNamespace, divisionId: string): Promise<Map<string, Count>> {
  const today = todayIst();
  const counts = new Map<string, Count>();
  const base = `${MARK_PREFIX}${divisionId}:`;
  await Promise.all(
    monthsBetween(schoolYearStart(today), today).map(async (month) => {
      let cursor: string | undefined;
      do {
        const page: KVNamespaceListResult<MarkMetadata> = await kv.list<MarkMetadata>({ prefix: `${base}${month}`, cursor });
        const days = await Promise.all(
          page.keys.map(async ({ name, metadata }): Promise<MarkMetadata | null> => {
            if (metadata?.status) return metadata;
            // Marks saved before F36 have no metadata.
            const raw = await kv.get(name);
            if (!raw) return null;
            const mark = JSON.parse(raw) as { status: AttendanceStatus; half_leave?: string };
            return { status: mark.status, ...(mark.half_leave ? { half: true as const } : {}) };
          }),
        );
        page.keys.forEach(({ name }, i) => {
          const day = days[i];
          const [date, studentId] = name.slice(base.length).split(':') as [string, string];
          // Approved leave is marked ahead; those days have not come yet.
          if (!day || day.status === 'unmarked' || date > today) return;
          const count = counts.get(studentId) ?? { present: 0, marked: 0 };
          count.marked += 1;
          count.present += presentShare(day.status, day.half);
          counts.set(studentId, count);
        });
        cursor = page.list_complete ? undefined : page.cursor;
      } while (cursor);
    }),
  );
  return counts;
}

/**
 * Days per child since 1 June. A child who changed class after that day (F41) keeps the days from
 * the class before. Also used for the report card (F37).
 */
export async function countDivision(kv: KVNamespace, divisionId: string): Promise<Map<string, Count>> {
  const [counts, students] = await Promise.all([countMarks(kv, divisionId), listStudentsInDivision(kv, divisionId)]);
  const since = schoolYearStart();
  const moved = students.flatMap((s) => {
    const before = s.past_classes?.at(-1);
    return before && before.until >= since && before.division_id !== divisionId ? [{ id: s.id, from: before.division_id }] : [];
  });
  for (const from of new Set(moved.map((m) => m.from))) {
    const earlier = await countMarks(kv, from);
    for (const { id } of moved.filter((m) => m.from === from)) {
      const [a, b] = [earlier.get(id), counts.get(id)];
      if (a) counts.set(id, { present: a.present + (b?.present ?? 0), marked: a.marked + (b?.marked ?? 0) });
    }
  }
  return counts;
}

function belowLimit(count: Count | undefined, limit: number): AttendanceCount | null {
  if (!count || count.marked < MIN_MARKED_DAYS || count.present * 100 >= limit * count.marked) return null;
  return { ...count, percent: Math.min(Math.round((count.present * 100) / count.marked), limit - 1) };
}

async function lowInDivision(
  kv: KVNamespace,
  divisionId: string,
  limit: number,
): Promise<(AttendanceCount & { student: StudentRecord })[]> {
  const [students, counts] = await Promise.all([listStudentsInDivision(kv, divisionId), countDivision(kv, divisionId)]);
  return students.flatMap((student) => {
    const low = belowLimit(counts.get(student.id), limit);
    return low ? [{ ...low, student }] : [];
  });
}

/** The whole school, lowest first. */
export async function schoolLowAttendance(kv: KVNamespace) {
  const limit = await getLowLimit(kv);
  const settings = { limit, since: schoolYearStart(), min_days: MIN_MARKED_DAYS };
  if (limit === null) return { ...settings, students: [] };
  const divisions = (await listClassesWithDivisions(kv)).flatMap((k) =>
    k.divisions.map((d) => ({ id: d.id, class_name: k.name, division_name: d.name })),
  );
  const students = [];
  for (let i = 0; i < divisions.length; i += CHUNK) {
    const found = await Promise.all(
      divisions.slice(i, i + CHUNK).map(async ({ id, ...names }) =>
        (await lowInDivision(kv, id, limit)).map(({ student, ...count }) => ({
          student_id: student.id,
          name: student.name,
          admission_no: student.admission_no,
          ...names,
          ...count,
        })),
      ),
    );
    students.push(...found.flat());
  }
  students.sort((a, b) => a.percent - b.percent || a.name.localeCompare(b.name));
  return { ...settings, students };
}

/** Null when the user is not a class teacher. */
export async function classLowAttendance(kv: KVNamespace, userId: string) {
  const ctx = await resolveTeacherContext(kv, userId);
  if (!ctx.ok) return null;
  const limit = await getLowLimit(kv);
  const low = limit === null ? [] : await lowInDivision(kv, ctx.classTeacher.division_id, limit);
  return { limit, since: schoolYearStart(), students: low.map(({ student, ...count }) => ({ student_id: student.id, ...count })) };
}

/** For the class teacher's home page. */
export async function divisionLowIds(kv: KVNamespace, divisionId: string): Promise<Set<string>> {
  const limit = await getLowLimit(kv);
  return new Set(limit === null ? [] : (await lowInDivision(kv, divisionId, limit)).map(({ student }) => student.id));
}

/** `low` is null unless the child is below the limit. The caller has checked access to the child. */
export async function childLowAttendance(kv: KVNamespace, studentId: string) {
  const [limit, student] = await Promise.all([getLowLimit(kv), getStudent(kv, studentId)]);
  if (limit === null || !student) return { low: null };
  const low = belowLimit((await countDivision(kv, student.division_id)).get(studentId), limit);
  return { low: low && { ...low, limit, since: schoolYearStart() } };
}
