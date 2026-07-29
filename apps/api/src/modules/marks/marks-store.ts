import {
  findTeacherByUserId,
  getStudent,
  getSubject,
  linkedContactStudentView,
  listStudentsInDivision,
  listTeachingAssignments,
  type StudentRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';

export type MarksStatus = 'draft' | 'published';

export type MarksEntryRecord = {
  student_id: string;
  assignment_id: string;
  score: number | null;
  feedback: string | null;
  status: MarksStatus;
  published_at: string | null;
  updated_at: string;
};

const P = {
  entry: 'marks:entry:',
};

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

function entryKey(assignmentId: string, studentId: string) {
  return `${P.entry}${assignmentId}:${studentId}`;
}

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

  const now = new Date().toISOString();
  const existing = await getJson<MarksEntryRecord>(kv, entryKey(input.assignmentId, input.studentId));
  const row: MarksEntryRecord = {
    student_id: input.studentId,
    assignment_id: input.assignmentId,
    score: input.score,
    feedback: input.feedback?.trim() || null,
    status: existing?.status === 'published' ? 'published' : 'draft',
    published_at: existing?.published_at ?? null,
    updated_at: now,
  };
  await putJson(kv, entryKey(input.assignmentId, input.studentId), row);
  return { ok: true, entry: row };
}

export async function publishMarksAssignment(
  kv: KVNamespace,
  userId: string,
  assignmentId: string,
): Promise<
  | { ok: true; published_count: number; notified_count: number; assignment_id: string }
  | { ok: false; code: 'NOT_ASSIGNED' | 'NOT_FOUND' | 'CONFLICT' }
> {
  const gate = await assignmentForTeacher(kv, userId, assignmentId);
  if (!gate.ok) {
    if (gate.code === 'NOT_FOUND') return { ok: false, code: 'NOT_FOUND' };
    return { ok: false, code: 'NOT_ASSIGNED' };
  }

  const students = await listStudentsInDivision(kv, gate.assignment.division_id);
  const inClass = students.filter((s) => studentInAssignment(s, gate.assignment));
  let published_count = 0;
  const now = new Date().toISOString();

  for (const student of inClass) {
    const key = entryKey(assignmentId, student.id);
    const row = await getJson<MarksEntryRecord>(kv, key);
    if (!row || row.status === 'published') continue;
    row.status = 'published';
    row.published_at = now;
    row.updated_at = now;
    await putJson(kv, key, row);
    published_count += 1;
  }

  if (published_count === 0) return { ok: false, code: 'CONFLICT' };

  return {
    ok: true,
    published_count,
    notified_count: published_count,
    assignment_id: assignmentId,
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
  const subjects = [];
  for (const a of assignments) {
    const subject = await getSubject(kv, a.subject_id);
    const entry = await getJson<MarksEntryRecord>(kv, entryKey(a.id, studentId));
    if (entry?.status === 'published') {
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
  const entry = await getJson<MarksEntryRecord>(kv, entryKey(assignment.id, studentId));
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
  const data = [];
  for (const a of rows) {
    const subject = await getSubject(kv, a.subject_id);
    let draft_count = 0;
    let published_count = 0;
    const students = await listStudentsInDivision(kv, a.division_id);
    for (const s of students) {
      if (!studentInAssignment(s, a)) continue;
      const entry = await getJson<MarksEntryRecord>(kv, entryKey(a.id, s.id));
      if (!entry) continue;
      if (entry.status === 'published') published_count += 1;
      else draft_count += 1;
    }
    data.push({
      assignment_id: a.id,
      class_id: a.class_id,
      division_id: a.division_id,
      subject_id: a.subject_id,
      subject_name: subject?.name ?? 'Subject',
      draft_count,
      published_count,
    });
  }
  return { ok: true as const, data };
}
