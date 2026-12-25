/**
 * F54 — grades beyond exams, such as art, sports and behaviour. The office names the areas and the
 * scale, the class teacher grades the children for one exam, and the report card copies the grades.
 * Parents see them only on the approved report card.
 */
import { withKeyLock } from '../../lib/key-lock';
import { getDefinedExam, isExamClosed } from '../marks/defined-exam-store';
import {
  findClassTeacherForTeacher,
  findTeacherByUserId,
  getClass,
  getDivision,
  listStudentsInDivision,
} from '../roster/roster-store';
import { reportCardStatus } from './report-card-store';

export const MAX_AREAS = 12;
export const SCALES = { 'A-C': ['A', 'B', 'C'], 'A-E': ['A', 'B', 'C', 'D', 'E'] } as const;
export type GradeScale = keyof typeof SCALES;

export type GradeSettings = { areas: { id: string; name: string }[]; scale: GradeScale };
/** Area id → letter. */
export type Grades = Record<string, string>;

const SETTINGS = 'other-grades:settings';
const examPrefix = (examId: string) => `other-grades:exam:${examId}:`;
const gradesKey = (examId: string, studentId: string) => `${examPrefix(examId)}${studentId}`;

type Fail<C extends string> = { ok: false; code: C };

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export const gradeSettings = async (kv: KVNamespace): Promise<GradeSettings> =>
  (await getJson<GradeSettings>(kv, SETTINGS)) ?? { areas: [], scale: 'A-E' };

/** An area keeps its id when it is renamed, so its grades stay. One without an id is new. */
export async function saveGradeSettings(
  kv: KVNamespace,
  input: { areas: { id: string | null; name: string }[]; scale: GradeScale },
): Promise<{ ok: true; settings: GradeSettings } | Fail<'DUPLICATE_AREA' | 'CHANGED'>> {
  const names = input.areas.map((a) => a.name.toLocaleLowerCase());
  if (new Set(names).size !== names.length) return { ok: false, code: 'DUPLICATE_AREA' };
  return withKeyLock(SETTINGS, async () => {
    const known = new Set((await gradeSettings(kv)).areas.map((a) => a.id));
    const ids = input.areas.flatMap((a) => (a.id === null ? [] : [a.id]));
    if (ids.some((id) => !known.has(id)) || new Set(ids).size !== ids.length) {
      return { ok: false as const, code: 'CHANGED' as const };
    }
    const settings: GradeSettings = {
      scale: input.scale,
      areas: input.areas.map((a) => ({ id: a.id ?? `area_${crypto.randomUUID().slice(0, 8)}`, name: a.name })),
    };
    await kv.put(SETTINGS, JSON.stringify(settings));
    return { ok: true as const, settings };
  });
}

/** Leaves out areas that were removed and letters that the scale no longer has. */
function valid(grades: Grades | null, settings: GradeSettings): Grades {
  const letters: readonly string[] = SCALES[settings.scale];
  return Object.fromEntries(
    settings.areas.flatMap(({ id }) => (grades?.[id] && letters.includes(grades[id]) ? [[id, grades[id]]] : [])),
  );
}

export async function childGrades(kv: KVNamespace, settings: GradeSettings, examId: string, studentId: string) {
  return settings.areas.length ? valid(await getJson<Grades>(kv, gradesKey(examId, studentId)), settings) : {};
}

/** The class teacher's own class, for an exam that is still open. */
async function ownClass(kv: KVNamespace, userId: string, examId: string) {
  const teacher = await findTeacherByUserId(kv, userId);
  const own = teacher && (await findClassTeacherForTeacher(kv, teacher.id));
  if (!own) return { ok: false as const, code: 'NOT_CLASS_TEACHER' as const };
  const exam = await getDefinedExam(kv, examId);
  if (!exam || (await isExamClosed(kv, exam))) return { ok: false as const, code: 'NOT_FOUND' as const };
  const students = (await listStudentsInDivision(kv, own.division_id))
    .filter((s) => s.class_id === own.class_id)
    .sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true as const, own, exam, students };
}

export async function teacherGrades(kv: KVNamespace, userId: string, examId: string) {
  const found = await ownClass(kv, userId, examId);
  if (!found.ok) return found;
  const { own, exam } = found;
  const [settings, klass, division, report_status] = await Promise.all([
    gradeSettings(kv),
    getClass(kv, own.class_id),
    getDivision(kv, own.division_id),
    reportCardStatus(kv, examId, own.division_id),
  ]);
  const students = await Promise.all(
    found.students.map(async (s) => ({
      student_id: s.id,
      name: s.name,
      grades: await childGrades(kv, settings, examId, s.id),
    })),
  );
  return {
    ok: true as const,
    view: {
      exam_name: exam.name,
      class_label: `${klass?.name ?? ''} ${division?.name ?? ''}`.trim(),
      areas: settings.areas,
      letters: SCALES[settings.scale],
      report_status,
      students,
    },
  };
}

/** `null` takes a grade away; what is not named stays. Saves all of it, or nothing. */
export async function saveTeacherGrades(
  kv: KVNamespace,
  userId: string,
  examId: string,
  changes: { student_id: string; grades: Record<string, string | null> }[],
): Promise<{ ok: true; class_id: string; division_id: string } | Fail<'NOT_CLASS_TEACHER' | 'NOT_FOUND' | 'CHANGED'>> {
  const found = await ownClass(kv, userId, examId);
  if (!found.ok) return found;
  const settings = await gradeSettings(kv);
  const letters: readonly string[] = SCALES[settings.scale];
  const areas = new Set(settings.areas.map((a) => a.id));
  const inClass = new Set(found.students.map((s) => s.id));
  const fits = changes.every(
    (c) =>
      inClass.has(c.student_id) &&
      Object.entries(c.grades).every(([id, letter]) => areas.has(id) && (letter === null || letters.includes(letter))),
  );
  // The office changed the areas, or a child left, while the page was open.
  if (!fits) return { ok: false, code: 'CHANGED' };
  return withKeyLock(examPrefix(examId) + found.own.division_id, async () => {
    for (let i = 0; i < changes.length; i += 5) {
      await Promise.all(
        changes.slice(i, i + 5).map(async ({ student_id, grades }) => {
          const key = gradesKey(examId, student_id);
          const next = Object.entries({ ...(await getJson<Grades>(kv, key)), ...grades }).filter(([, v]) => v !== null);
          if (next.length) await kv.put(key, JSON.stringify(Object.fromEntries(next)));
          else await kv.delete(key);
        }),
      );
    }
    return { ok: true as const, class_id: found.own.class_id, division_id: found.own.division_id };
  });
}

/** An exam can only be deleted while nothing is published for it. */
export async function deleteExamGrades(kv: KVNamespace, examId: string): Promise<void> {
  for (;;) {
    const page = await kv.list({ prefix: examPrefix(examId) });
    await Promise.all(page.keys.map(({ name }) => kv.delete(name)));
    if (page.list_complete) return;
  }
}
