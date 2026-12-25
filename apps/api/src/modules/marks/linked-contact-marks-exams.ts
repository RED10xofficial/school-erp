import {
  getSubject,
  getStudent,
  linkedContactStudentView,
  listTeachingAssignments,
  type StudentRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';
import { placementInYear } from '../roster/placements';
import { getDefinedExam, isExamClosed, listDefinedExams, type DefinedExamRecord } from './defined-exam-store';
import { getMarksEntryForScope } from './marks-entry-keys';

function isActiveAssignment(row: TeachingAssignmentRecord, onDate = new Date().toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}

type Cell = { status: 'published' | 'not_published'; score?: number };

/**
 * The child's marks in one exam, by subject. The class is the one of the exam's school year (F41),
 * and marks by a teacher who no longer has the subject still count.
 */
async function examCells(
  kv: KVNamespace,
  student: StudentRecord,
  assignments: TeachingAssignmentRecord[],
  exam: DefinedExamRecord,
): Promise<Map<string, Cell>> {
  const [placement, closed] = [placementInYear(student, exam.school_year), await isExamClosed(kv, exam)];
  const rows = assignments.filter(
    (a) => a.class_id === placement?.class_id && a.division_id === placement.division_id,
  );
  const entries = await Promise.all(rows.map((a) => getMarksEntryForScope(kv, a.id, student.id, exam.id)));
  const cells = new Map<string, Cell & { at: string }>();
  rows.forEach((a, i) => {
    const entry = entries[i];
    const known = cells.get(a.subject_id);
    if (entry?.status === 'published' && entry.published_at) {
      if (!known || entry.published_at > known.at) {
        cells.set(a.subject_id, {
          status: 'published',
          ...(entry.score === null ? {} : { score: entry.score }),
          at: entry.published_at,
        });
      }
    } else if (!known && !closed && isActiveAssignment(a)) {
      cells.set(a.subject_id, { status: 'not_published', at: '' });
    }
  });
  return new Map([...cells].map(([id, { status, score }]) => [id, { status, ...(score === undefined ? {} : { score }) }]));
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

  // The present school year first.
  const catalog = (await listDefinedExams(kv)).sort((a, b) => b.school_year.localeCompare(a.school_year));
  const assignments = await listTeachingAssignments(kv);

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
    const cells = await examCells(kv, student, assignments, exam);
    const subjects = await Promise.all(
      [...cells].map(async ([subject_id, cell]) => ({
        subject_id,
        subject_name: (await getSubject(kv, subject_id))?.name ?? 'Subject',
        ...cell,
      })),
    );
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
    const exams: DefinedExamRecord[] = [];
    for (const id of compareIds) {
      const exam = await getDefinedExam(kv, id);
      if (!exam) return { ok: false, code: 'NOT_FOUND' };
      exams.push(exam);
    }
    const columns = await Promise.all(exams.map((exam) => examCells(kv, student, assignments, exam)));
    const subjectIds = [...new Set(columns.flatMap((cells) => [...cells.keys()]))];
    const rows = await Promise.all(
      subjectIds.map(async (subject_id) => ({
        subject_id,
        subject_name: (await getSubject(kv, subject_id))?.name ?? 'Subject',
        cells: exams.map((exam, i) => ({
          defined_exam_id: exam.id,
          ...(columns[i]!.get(subject_id) ?? { status: 'not_published' as const }),
        })),
      })),
    );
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
