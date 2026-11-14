import {
  getSubject,
  getStudent,
  linkedContactStudentView,
  listTeachingAssignments,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';
import { getDefinedExam, listDefinedExams, type DefinedExamRecord } from './defined-exam-store';
import { getMarksEntryForScope, type MarksEntryRecord } from './marks-entry-keys';

function isActiveAssignment(row: TeachingAssignmentRecord, onDate = new Date().toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}

function assignmentsForStudentSubject(
  assignments: TeachingAssignmentRecord[],
  student: { class_id: string; division_id: string },
  subjectId: string,
) {
  return assignments.filter(
    (a) =>
      isActiveAssignment(a) &&
      a.subject_id === subjectId &&
      a.class_id === student.class_id &&
      a.division_id === student.division_id,
  );
}

async function publishedCell(
  kv: KVNamespace,
  assignmentId: string,
  studentId: string,
  examId: string,
): Promise<{ status: 'published' | 'not_published'; score?: number }> {
  const entry = await getMarksEntryForScope(kv, assignmentId, studentId, examId);
  if (entry?.status === 'published' && entry.published_at) {
    return { status: 'published', score: entry.score ?? undefined };
  }
  return { status: 'not_published' };
}

export async function getLinkedContactMarksExams(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  options: { detailExamId?: string | null; compareExamIds?: string[] },
): Promise<
  | {
      ok: true;
      student: { student_id: string; display_name: string; class_name: string; division_name: string };
      catalog: DefinedExamRecord[];
      detail?: {
        defined_exam_id: string;
        name: string;
        subjects: Array<{
          subject_id: string;
          subject_name: string;
          status: 'published' | 'not_published';
          score?: number;
        }>;
      };
      compare?: {
        exam_ids: string[];
        rows: Array<{
          subject_id: string;
          subject_name: string;
          cells: Array<{
            defined_exam_id: string;
            status: 'published' | 'not_published';
            score?: number;
          }>;
        }>;
      };
    }
  | { ok: false; code: 'FROZEN' | 'NOT_LINKED' | 'NOT_FOUND' | 'VALIDATION' }
> {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return { ok: false, code: view.code === 'FROZEN' ? 'FROZEN' : 'NOT_LINKED' };

  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  const catalog = await listDefinedExams(kv);
  const assignments = await listTeachingAssignments(kv);
  const subjectIds = new Set<string>();
  for (const a of assignments) {
    if (!isActiveAssignment(a)) continue;
    if (a.class_id !== student.class_id || a.division_id !== student.division_id) continue;
    subjectIds.add(a.subject_id);
  }

  const studentView = {
    student_id: view.view.id,
    display_name: view.view.name,
    class_name: view.view.class_name,
    division_name: view.view.division_name,
  };

  let detail:
    | {
        defined_exam_id: string;
        name: string;
        subjects: Array<{
          subject_id: string;
          subject_name: string;
          status: 'published' | 'not_published';
          score?: number;
        }>;
      }
    | undefined;
  if (options.detailExamId) {
    const exam = await getDefinedExam(kv, options.detailExamId);
    if (!exam) return { ok: false, code: 'NOT_FOUND' };
    const subjects = [];
    for (const subjectId of subjectIds) {
      const subject = await getSubject(kv, subjectId);
      const assigns = assignmentsForStudentSubject(assignments, student, subjectId);
      const assignment = assigns[0];
      let status: 'published' | 'not_published' = 'not_published';
      let score: number | undefined;
      if (assignment) {
        const cell = await publishedCell(kv, assignment.id, studentId, exam.id);
        status = cell.status;
        score = cell.score;
      }
      subjects.push({
        subject_id: subjectId,
        subject_name: subject?.name ?? 'Subject',
        status,
        ...(score !== undefined ? { score } : {}),
      });
    }
    detail = { defined_exam_id: exam.id, name: exam.name, subjects };
  }

  let compare:
    | {
        exam_ids: string[];
        rows: Array<{
          subject_id: string;
          subject_name: string;
          cells: Array<{
            defined_exam_id: string;
            status: 'published' | 'not_published';
            score?: number;
          }>;
        }>;
      }
    | undefined;
  const compareIds = options.compareExamIds ?? [];
  if (compareIds.length > 0) {
    if (compareIds.length > 3) return { ok: false, code: 'VALIDATION' };
    for (const id of compareIds) {
      if (!(await getDefinedExam(kv, id))) return { ok: false, code: 'NOT_FOUND' };
    }
    const rows = [];
    for (const subjectId of subjectIds) {
      const subject = await getSubject(kv, subjectId);
      const assigns = assignmentsForStudentSubject(assignments, student, subjectId);
      const assignment = assigns[0];
      const cells = [];
      for (const examId of compareIds) {
        if (!assignment) {
          cells.push({ defined_exam_id: examId, status: 'not_published' as const });
          continue;
        }
        const cell = await publishedCell(kv, assignment.id, studentId, examId);
        cells.push({
          defined_exam_id: examId,
          status: cell.status,
          ...(cell.score !== undefined ? { score: cell.score } : {}),
        });
      }
      rows.push({
        subject_id: subjectId,
        subject_name: subject?.name ?? 'Subject',
        cells,
      });
    }
    compare = { exam_ids: compareIds, rows };
  }

  return {
    ok: true,
    student: studentView,
    catalog,
    ...(detail ? { detail } : {}),
    ...(compare ? { compare } : {}),
  };
}
