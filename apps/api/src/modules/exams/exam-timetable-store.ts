/** F37 — when each exam of a class takes place. All divisions of a class write the same paper. */
import { todayIst } from '../fees/fees-store';
import { getDefinedExam, listDefinedExams } from '../marks/defined-exam-store';
import {
  findTeacherByUserId,
  getClass,
  getStudent,
  getSubject,
  linkedContactStudentView,
  listClassesWithDivisions,
  listTeachingAssignments,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';

/** `note`: paper, hall or what to bring. */
export type ExamSitting = { subject_id: string; date: string; start: string; end: string; note: string };

const key = (examId: string, classId: string) => `exam-timetable:${examId}:${classId}`;

async function readSittings(kv: KVNamespace, examId: string, classId: string): Promise<ExamSitting[]> {
  const raw = await kv.get(key(examId, classId));
  return raw ? (JSON.parse(raw) as ExamSitting[]) : [];
}

async function activeAssignments(kv: KVNamespace): Promise<TeachingAssignmentRecord[]> {
  const today = todayIst();
  return (await listTeachingAssignments(kv)).filter((a) => a.ends_on == null || a.ends_on >= today);
}

/** Null for a subject that no longer exists. */
async function subjectNames(kv: KVNamespace, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  const rows = await Promise.all(unique.map((id) => getSubject(kv, id)));
  return new Map(rows.flatMap((s) => (s ? [[s.id, s.name] as const] : [])));
}

const inOrder = (a: { date: string; start: string }, b: { date: string; start: string }) =>
  `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`);

/** One exam for the office: every class, the subjects it learns and its sittings. */
export async function adminExamTimetable(kv: KVNamespace, examId: string) {
  const exam = await getDefinedExam(kv, examId);
  if (!exam) return null;
  const [classes, assignments] = await Promise.all([listClassesWithDivisions(kv), activeAssignments(kv)]);
  const rows = await Promise.all(classes.map((k) => readSittings(kv, examId, k.id)));
  const names = await subjectNames(kv, [...assignments, ...rows.flat()].map((x) => x.subject_id));
  return {
    exam,
    classes: classes.map((klass, i) => {
      const sittings = rows[i]!.filter((s) => names.has(s.subject_id));
      const learns = assignments.filter((a) => a.class_id === klass.id);
      const subjects = [...new Set([...learns, ...sittings].map((x) => x.subject_id))]
        .flatMap((id) => (names.has(id) ? [{ id, name: names.get(id)! }] : []))
        .sort((a, b) => a.name.localeCompare(b.name));
      return { id: klass.id, name: klass.name, subjects, sittings };
    }),
  };
}

export async function saveExamTimetable(
  kv: KVNamespace,
  examId: string,
  classId: string,
  sittings: ExamSitting[],
): Promise<{ ok: true } | { ok: false; code: 'NOT_FOUND' | 'BAD_SUBJECT' | 'OVERLAP' }> {
  if (!(await getDefinedExam(kv, examId)) || !(await getClass(kv, classId))) return { ok: false, code: 'NOT_FOUND' };
  const [assignments, current] = await Promise.all([activeAssignments(kv), readSittings(kv, examId, classId)]);
  // A subject whose teacher has left stays until the office removes it.
  const allowed = new Set([...assignments.filter((a) => a.class_id === classId), ...current].map((x) => x.subject_id));
  if (sittings.some((s) => !allowed.has(s.subject_id))) return { ok: false, code: 'BAD_SUBJECT' };
  const sorted = [...sittings].sort(inOrder);
  if (sorted.some((s, i) => i > 0 && s.date === sorted[i - 1]!.date && s.start < sorted[i - 1]!.end)) {
    return { ok: false, code: 'OVERLAP' };
  }
  if (sorted.length === 0) await kv.delete(key(examId, classId));
  else await kv.put(key(examId, classId), JSON.stringify(sorted));
  return { ok: true };
}

export async function deleteExamTimetables(kv: KVNamespace, examId: string): Promise<void> {
  const page = await kv.list({ prefix: key(examId, '') });
  await Promise.all(page.keys.map((k) => kv.delete(k.name)));
}

/** Exams of these classes that are not over yet, the soonest first. */
async function comingExams(kv: KVNamespace, classIds: string[]) {
  const [exams, classes] = await Promise.all([
    listDefinedExams(kv),
    Promise.all(classIds.map((id) => getClass(kv, id))),
  ]);
  const today = todayIst();
  const found = await Promise.all(
    exams.map(async (exam) => {
      const rows = (
        await Promise.all(
          classIds.map(async (classId, i) =>
            (await readSittings(kv, exam.id, classId)).map((s) => ({
              ...s,
              class_id: classId,
              class_name: classes[i]?.name ?? '',
            })),
          ),
        )
      ).flat();
      return { exam_id: exam.id, name: exam.name, rows };
    }),
  );
  const coming = found.filter(({ rows }) => rows.some((r) => r.date >= today));
  const names = await subjectNames(kv, coming.flatMap(({ rows }) => rows.map((r) => r.subject_id)));
  return coming
    .map((exam) => ({
      ...exam,
      rows: exam.rows
        .filter((r) => names.has(r.subject_id))
        .map((r) => ({ ...r, subject_name: names.get(r.subject_id)! }))
        .sort((a, b) => inOrder(a, b) || a.class_name.localeCompare(b.class_name)),
    }))
    .filter(({ rows }) => rows.length > 0)
    .sort((a, b) => inOrder(a.rows[0]!, b.rows[0]!));
}

export async function childExams(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };
  return { ok: true as const, today: todayIst(), data: await comingExams(kv, [student.class_id]) };
}

/** Exams of every class the teacher teaches. `mine`: they teach this subject there. */
export async function teacherExams(kv: KVNamespace, userId: string) {
  const [teacher, assignments] = await Promise.all([findTeacherByUserId(kv, userId), activeAssignments(kv)]);
  const own = assignments.filter((a) => a.teacher_id === teacher?.id);
  const exams = await comingExams(kv, [...new Set(own.map((a) => a.class_id))]);
  return {
    today: todayIst(),
    data: exams.map((exam) => ({
      ...exam,
      rows: exam.rows.map((row) => ({
        ...row,
        mine: own.some((a) => a.class_id === row.class_id && a.subject_id === row.subject_id),
      })),
    })),
  };
}
