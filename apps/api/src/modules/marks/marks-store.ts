import { createMarksAdHocAnnouncement } from '../announcements/announce-store';
import {
  findClassTeacherForTeacher,
  findTeacherByUserId,
  getClass,
  getDivision,
  getStudent,
  getSubject,
  linkedContactStudentView,
  listStudentsInDivision,
  listTeachingAssignments,
  type StudentRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';
import { getDefinedExam, isExamClosed, listDefinedExams, listOpenExamIds } from './defined-exam-store';
import {
  getMarksEntryForScope,
  listAssignmentMarks,
  marksEntryKey,
  newestByStudent,
  putMarksEntryJson,
  type MarksEntryRecord,
} from './marks-entry-keys';

export type MarksStatus = 'draft' | 'published';
export type { MarksEntryRecord };

function isActiveAssignment(row: TeachingAssignmentRecord, onDate = new Date().toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}

export async function getTeachingAssignment(
  kv: KVNamespace,
  assignmentId: string,
): Promise<TeachingAssignmentRecord | null> {
  const rows = await listTeachingAssignments(kv);
  return rows.find((r) => r.id === assignmentId) ?? null;
}

async function assignmentForTeacher(
  kv: KVNamespace,
  userId: string,
  assignmentId: string,
): Promise<
  | { ok: true; teacherId: string; assignment: TeachingAssignmentRecord }
  | { ok: false; code: 'NOT_TEACHER' | 'NOT_ASSIGNED' | 'NOT_FOUND' }
> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };
  const assignment = await getTeachingAssignment(kv, assignmentId);
  if (!assignment) return { ok: false, code: 'NOT_FOUND' };
  if (!isActiveAssignment(assignment)) return { ok: false, code: 'NOT_ASSIGNED' };
  if (assignment.teacher_id !== teacher.id) return { ok: false, code: 'NOT_ASSIGNED' };
  return { ok: true, teacherId: teacher.id, assignment };
}

function studentInAssignment(student: StudentRecord, assignment: TeachingAssignmentRecord) {
  return student.class_id === assignment.class_id && student.division_id === assignment.division_id;
}

export async function upsertMarksEntry(
  kv: KVNamespace,
  input: {
    userId: string;
    assignmentId: string;
    studentId: string;
    score: number | null;
    feedback: string | null;
    /** F20 — when set (including null), scopes draft to exam or ad-hoc bucket */
    definedExamId?: string | null;
  },
): Promise<
  | { ok: true; entry: MarksEntryRecord }
  | { ok: false; code: 'NOT_TEACHER' | 'NOT_ASSIGNED' | 'NOT_FOUND' | 'VALIDATION' }
> {
  const gate = await assignmentForTeacher(kv, input.userId, input.assignmentId);
  if (!gate.ok) {
    if (gate.code === 'NOT_FOUND') return { ok: false, code: 'NOT_FOUND' };
    return { ok: false, code: 'NOT_ASSIGNED' };
  }

  const student = await getStudent(kv, input.studentId);
  if (!student || !studentInAssignment(student, gate.assignment)) {
    return { ok: false, code: 'NOT_FOUND' };
  }

  if (input.score != null && (input.score < 0 || input.score > 100)) {
    return { ok: false, code: 'VALIDATION' };
  }

  if (typeof input.definedExamId === 'string') {
    const exam = await getDefinedExam(kv, input.definedExamId);
    if (!exam || (await isExamClosed(kv, exam))) return { ok: false, code: 'NOT_FOUND' };
  }

  return { ok: true, entry: await writeEntry(kv, input) };
}

/** A mark that parents can see already stays published. */
async function writeEntry(
  kv: KVNamespace,
  input: {
    assignmentId: string;
    studentId: string;
    score: number | null;
    feedback: string | null;
    definedExamId?: string | null;
  },
): Promise<MarksEntryRecord> {
  const { assignmentId, studentId, definedExamId } = input;
  const existing = await getMarksEntryForScope(kv, assignmentId, studentId, definedExamId);
  const row: MarksEntryRecord = {
    student_id: studentId,
    assignment_id: assignmentId,
    score: input.score,
    feedback: input.feedback?.trim() || null,
    status: existing?.status === 'published' ? 'published' : 'draft',
    published_at: existing?.published_at ?? null,
    updated_at: new Date().toISOString(),
    ...(definedExamId !== undefined ? { defined_exam_id: definedExamId } : {}),
  };
  await putMarksEntryJson(kv, marksEntryKey(assignmentId, studentId, definedExamId), row);
  return row;
}

/** `definedExamId` null: marks outside an exam. */
export type MarksScope = { userId: string; assignmentId: string; definedExamId: string | null };

/** F54 — many marks of one class at once. Checked as a whole first, so it saves all of them or none. */
export async function saveMarksEntries(
  kv: KVNamespace,
  scope: MarksScope,
  rows: { student_id: string; score: number | null; feedback: string | null }[],
): Promise<{ ok: true; saved: number } | { ok: false; code: 'NOT_TEACHER' | 'NOT_ASSIGNED' | 'NOT_FOUND' | 'NOT_IN_CLASS' }> {
  const gate = await assignmentForTeacher(kv, scope.userId, scope.assignmentId);
  if (!gate.ok) return gate;
  if (scope.definedExamId !== null) {
    const exam = await getDefinedExam(kv, scope.definedExamId);
    if (!exam || (await isExamClosed(kv, exam))) return { ok: false, code: 'NOT_FOUND' };
  }
  const inClass = new Set(
    (await listStudentsInDivision(kv, gate.assignment.division_id))
      .filter((s) => studentInAssignment(s, gate.assignment))
      .map((s) => s.id),
  );
  if (rows.some((r) => !inClass.has(r.student_id))) return { ok: false, code: 'NOT_IN_CLASS' };
  const { assignmentId, definedExamId } = scope;
  // A few at a time, to stay within the requests a Worker may have open.
  for (let i = 0; i < rows.length; i += 5) {
    await Promise.all(
      rows
        .slice(i, i + 5)
        .map((r) => writeEntry(kv, { assignmentId, definedExamId, studentId: r.student_id, score: r.score, feedback: r.feedback })),
    );
  }
  return { ok: true, saved: rows.length };
}

export async function publishMarksAssignment(
  kv: KVNamespace,
  userId: string,
  assignmentId: string,
  options?: { definedExamId?: string | null; f20Publish?: boolean },
): Promise<
  | {
      ok: true;
      published_count: number;
      notified_count: number;
      assignment_id: string;
      defined_exam_id?: string | null;
      announce_id?: string | null;
    }
  | { ok: false; code: 'NOT_ASSIGNED' | 'NOT_FOUND' | 'CONFLICT' }
> {
  const gate = await assignmentForTeacher(kv, userId, assignmentId);
  if (!gate.ok) {
    if (gate.code === 'NOT_FOUND') return { ok: false, code: 'NOT_FOUND' };
    return { ok: false, code: 'NOT_ASSIGNED' };
  }

  const examScope = options?.f20Publish ? options.definedExamId : undefined;
  if (typeof examScope === 'string') {
    const exam = await getDefinedExam(kv, examScope);
    if (!exam || (await isExamClosed(kv, exam))) return { ok: false, code: 'NOT_FOUND' };
  }

  const students = await listStudentsInDivision(kv, gate.assignment.division_id);
  const inClass = students.filter((s) => studentInAssignment(s, gate.assignment));
  let published_count = 0;
  const now = new Date().toISOString();

  await Promise.all(inClass.map((s) => getMarksEntryForScope(kv, assignmentId, s.id, examScope)));
  for (const student of inClass) {
    const key = marksEntryKey(assignmentId, student.id, examScope);
    const row = await getMarksEntryForScope(kv, assignmentId, student.id, examScope);
    if (!row || row.status === 'published') continue;
    row.status = 'published';
    row.published_at = now;
    row.updated_at = now;
    await putMarksEntryJson(kv, key, row);
    published_count += 1;
  }

  if (published_count === 0) return { ok: false, code: 'CONFLICT' };

  let announce_id: string | null = null;
  if (options?.f20Publish && options.definedExamId === null) {
    const subject = await getSubject(kv, gate.assignment.subject_id);
    const ann = await createMarksAdHocAnnouncement(kv, {
      userId,
      classId: gate.assignment.class_id,
      divisionId: gate.assignment.division_id,
      subjectName: subject?.name ?? 'Subject',
    });
    announce_id = ann.id;
  }

  return {
    ok: true,
    published_count,
    notified_count: published_count,
    assignment_id: assignmentId,
    ...(options?.f20Publish
      ? { defined_exam_id: options.definedExamId ?? null, announce_id }
      : {}),
  };
}

function subjectsForStudentClass(
  assignments: TeachingAssignmentRecord[],
  student: StudentRecord,
): TeachingAssignmentRecord[] {
  const seen = new Set<string>();
  const out: TeachingAssignmentRecord[] = [];
  for (const a of assignments) {
    if (!isActiveAssignment(a)) continue;
    if (a.class_id !== student.class_id || a.division_id !== student.division_id) continue;
    if (seen.has(a.subject_id)) continue;
    seen.add(a.subject_id);
    out.push(a);
  }
  return out;
}

export async function listLinkedContactMarks(
  kv: KVNamespace,
  userId: string,
  studentId: string,
): Promise<
  | {
      ok: true;
      student: { student_id: string; display_name: string; class_name: string; division_name: string };
      subjects: Array<{
        subject_id: string;
        subject_name: string;
        status: 'published' | 'not_published';
        score?: number;
      }>;
    }
  | { ok: false; code: 'FROZEN' | 'NOT_LINKED' | 'NOT_FOUND' }
> {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return { ok: false, code: view.code === 'FROZEN' ? 'FROZEN' : view.code };

  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  const assignments = subjectsForStudentClass(await listTeachingAssignments(kv), student);
  const openExamIds = await listOpenExamIds(kv);
  const subjects = [];
  for (const a of assignments) {
    const [subject, marks] = await Promise.all([
      getSubject(kv, a.subject_id),
      listAssignmentMarks(kv, a.id, [studentId], openExamIds),
    ]);
    const entry = newestByStudent(marks).get(studentId);
    if (entry) {
      subjects.push({
        subject_id: a.subject_id,
        subject_name: subject?.name ?? 'Subject',
        status: 'published' as const,
        score: entry.score ?? undefined,
      });
    } else {
      subjects.push({
        subject_id: a.subject_id,
        subject_name: subject?.name ?? 'Subject',
        status: 'not_published' as const,
      });
    }
  }

  return {
    ok: true,
    student: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name,
    },
    subjects,
  };
}

export async function getLinkedContactMarkDetail(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  subjectId: string,
): Promise<
  | {
      ok: true;
      detail: {
        student: { student_id: string; display_name: string; class_name: string; division_name: string };
        subject_id: string;
        subject_name: string;
        score: number | null;
        feedback: string | null;
        status: 'published';
        published_at: string;
      };
    }
  | { ok: false; code: 'FROZEN' | 'FORBIDDEN' | 'NOT_FOUND' | 'NOT_LINKED' }
> {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return { ok: false, code: view.code === 'FROZEN' ? 'FROZEN' : 'FORBIDDEN' };

  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  const assignments = (await listTeachingAssignments(kv)).filter(
    (a) =>
      isActiveAssignment(a) &&
      a.subject_id === subjectId &&
      a.class_id === student.class_id &&
      a.division_id === student.division_id,
  );
  if (assignments.length === 0) return { ok: false, code: 'NOT_FOUND' };

  const assignment = assignments[0]!;
  const marks = await listAssignmentMarks(kv, assignment.id, [studentId], await listOpenExamIds(kv));
  const newest = newestByStudent(marks).get(studentId);
  const entry = newest ? await getMarksEntryForScope(kv, assignment.id, studentId, newest.exam_id) : null;
  if (!entry || entry.status !== 'published' || !entry.published_at) {
    return { ok: false, code: 'FORBIDDEN' };
  }

  const subject = await getSubject(kv, subjectId);
  return {
    ok: true,
    detail: {
      student: {
        student_id: view.view.id,
        display_name: view.view.name,
        class_name: view.view.class_name,
        division_name: view.view.division_name,
      },
      subject_id: subjectId,
      subject_name: subject?.name ?? 'Subject',
      score: entry.score,
      feedback: entry.feedback,
      status: 'published',
      published_at: entry.published_at,
    },
  };
}

export async function listTeacherMarksAssignments(kv: KVNamespace, userId: string) {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false as const, code: 'NOT_TEACHER' as const };

  const rows = (await listTeachingAssignments(kv)).filter(
    (a) => a.teacher_id === teacher.id && isActiveAssignment(a),
  );
  const openExamIds = await listOpenExamIds(kv);
  const data = [];
  for (const a of rows) {
    const [subject, klass, division] = await Promise.all([
      getSubject(kv, a.subject_id),
      getClass(kv, a.class_id),
      getDivision(kv, a.division_id),
    ]);
    const students = (await listStudentsInDivision(kv, a.division_id)).filter((s) => studentInAssignment(s, a));
    const marks = await listAssignmentMarks(kv, a.id, students.map((s) => s.id), openExamIds);
    data.push({
      assignment_id: a.id,
      class_id: a.class_id,
      division_id: a.division_id,
      subject_id: a.subject_id,
      subject_name: subject?.name ?? 'Subject',
      class_label: `${klass?.name ?? ''} ${division?.name ?? ''}`.trim(),
      draft_count: marks.filter((m) => m.status === 'draft').length,
      published_count: marks.filter((m) => m.status === 'published').length,
    });
  }
  return { ok: true as const, data };
}

const byName = (a: StudentRecord, b: StudentRecord) => a.name.localeCompare(b.name);

/**
 * The children of one assignment with their marks, drafts included. The scope is as for saving:
 * undefined = marks without an exam choice, null = ad-hoc, string = that exam.
 * A child without a mark is an empty draft that was never saved (`updated_at` null).
 */
export async function listTeacherMarksEntries(
  kv: KVNamespace,
  userId: string,
  assignmentId: string,
  definedExamId?: string | null,
) {
  const gate = await assignmentForTeacher(kv, userId, assignmentId);
  if (!gate.ok) return gate;
  const { assignment } = gate;

  if (typeof definedExamId === 'string') {
    const exam = await getDefinedExam(kv, definedExamId);
    if (!exam || (await isExamClosed(kv, exam))) return { ok: false as const, code: 'NOT_FOUND' as const };
  }

  const students = (await listStudentsInDivision(kv, assignment.division_id))
    .filter((s) => studentInAssignment(s, assignment))
    .sort(byName);
  const entries = await Promise.all(
    students.map(async (s) => {
      const entry = await getMarksEntryForScope(kv, assignment.id, s.id, definedExamId);
      return {
        student_id: s.id,
        student_display_name: s.name,
        assignment_id: assignment.id,
        score: entry?.score ?? null,
        feedback: entry?.feedback ?? null,
        status: entry?.status ?? ('draft' as const),
        published_at: entry?.published_at ?? null,
        updated_at: entry?.updated_at ?? null,
      };
    }),
  );
  const subject = await getSubject(kv, assignment.subject_id);
  return {
    ok: true as const,
    page: {
      assignment_id: assignment.id,
      class_id: assignment.class_id,
      division_id: assignment.division_id,
      subject_name: subject?.name ?? 'Subject',
      entries,
    },
  };
}

/**
 * All subjects of the class teacher's own class, read-only, drafts included. Each cell is the mark
 * saved last in that subject, whichever exam it is for; a subject without a mark has no cell.
 */
export async function getTeacherMarksClassOverview(kv: KVNamespace, userId: string) {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false as const, code: 'NOT_TEACHER' as const };
  const own = await findClassTeacherForTeacher(kv, teacher.id);
  if (!own) return { ok: false as const, code: 'NO_CLASS_TEACHER' as const };

  const assignments = (await listTeachingAssignments(kv)).filter(
    (a) => isActiveAssignment(a) && a.class_id === own.class_id && a.division_id === own.division_id,
  );
  const subjects = await Promise.all(
    [...new Set(assignments.map((a) => a.subject_id))].map(async (subject_id) => ({
      subject_id,
      subject_name: (await getSubject(kv, subject_id))?.name ?? 'Subject',
    })),
  );

  const scopes: Array<string | null | undefined> = [undefined, null];
  for (const exam of await listDefinedExams(kv)) {
    if (!(await isExamClosed(kv, exam))) scopes.push(exam.id);
  }

  const inClass = (await listStudentsInDivision(kv, own.division_id))
    .filter((s) => s.class_id === own.class_id)
    .sort(byName);
  const students = await Promise.all(
    inClass.map(async (s) => {
      const latest = new Map<string, MarksEntryRecord>();
      await Promise.all(
        assignments.flatMap((a) =>
          scopes.map(async (scope) => {
            const entry = await getMarksEntryForScope(kv, a.id, s.id, scope);
            const known = latest.get(a.subject_id);
            if (entry && (!known || entry.updated_at > known.updated_at)) latest.set(a.subject_id, entry);
          }),
        ),
      );
      return {
        student_id: s.id,
        display_name: s.name,
        cells: subjects.flatMap(({ subject_id }) => {
          const entry = latest.get(subject_id);
          return entry ? [{ subject_id, status: entry.status, score: entry.score }] : [];
        }),
      };
    }),
  );

  return {
    ok: true as const,
    overview: { class_id: own.class_id, division_id: own.division_id, subjects, students },
  };
}
