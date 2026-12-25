import { activeSchoolYear, calendarSchoolYear, movedSchoolYear } from '../../lib/school-year';
import { deleteExamTimetables } from '../exams/exam-timetable-store';
import { deleteExamGrades } from '../exams/other-grades-store';

export type DefinedExamRecord = {
  id: string;
  name: string;
  sort_order: number;
  school_year: string;
};

const P = {
  item: 'defined-exam:',
  list: 'defined-exams:list',
  used: 'defined-exam-used:',
};

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

export const currentSchoolYear = () => calendarSchoolYear();

/**
 * F41 — after the move to a new year, marks for an exam of the year before would go to the wrong
 * children, so teachers can no longer choose it.
 */
export async function isExamClosed(kv: KVNamespace, exam: DefinedExamRecord): Promise<boolean> {
  const moved = await movedSchoolYear(kv);
  return moved !== null && exam.school_year < moved;
}

async function listIds(kv: KVNamespace): Promise<string[]> {
  return (await getJson<string[]>(kv, P.list)) ?? [];
}

async function persistList(kv: KVNamespace, ids: string[]): Promise<void> {
  await putJson(kv, P.list, ids);
}

export async function listDefinedExams(kv: KVNamespace): Promise<DefinedExamRecord[]> {
  const ids = await listIds(kv);
  const out: DefinedExamRecord[] = [];
  for (const id of ids) {
    const row = await getJson<DefinedExamRecord>(kv, `${P.item}${id}`);
    if (row) out.push(row);
  }
  return out.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

/** Exams whose marks belong to the children now in the classes. */
export async function listOpenExamIds(kv: KVNamespace): Promise<string[]> {
  const exams = await listDefinedExams(kv);
  const closed = await Promise.all(exams.map((exam) => isExamClosed(kv, exam)));
  return exams.filter((_, i) => !closed[i]).map((exam) => exam.id);
}

export async function getDefinedExam(
  kv: KVNamespace,
  examId: string,
): Promise<DefinedExamRecord | null> {
  return getJson<DefinedExamRecord>(kv, `${P.item}${examId}`);
}

const MAX_SORT_ORDER = 9999;

function validSortOrder(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_SORT_ORDER;
}

function nameTaken(
  exams: DefinedExamRecord[],
  name: string,
  schoolYear: string,
  exceptId?: string,
): boolean {
  const wanted = name.toLocaleLowerCase();
  return exams.some(
    (e) => e.id !== exceptId && e.school_year === schoolYear && e.name.toLocaleLowerCase() === wanted,
  );
}

export async function createDefinedExam(
  kv: KVNamespace,
  input: { name: string; sort_order?: number },
): Promise<
  { ok: true; exam: DefinedExamRecord } | { ok: false; code: 'VALIDATION' | 'DUPLICATE' }
> {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 120) return { ok: false, code: 'VALIDATION' };
  if (input.sort_order != null && !validSortOrder(input.sort_order)) {
    return { ok: false, code: 'VALIDATION' };
  }

  const existing = await listDefinedExams(kv);
  const school_year = await activeSchoolYear(kv);
  if (nameTaken(existing, name, school_year)) return { ok: false, code: 'DUPLICATE' };
  let sort_order = input.sort_order;
  if (sort_order == null) {
    sort_order =
      existing.length === 0 ? 0 : Math.max(...existing.map((e) => e.sort_order), -1) + 1;
  }

  const exam: DefinedExamRecord = {
    id: crypto.randomUUID(),
    name,
    sort_order,
    school_year,
  };
  await putJson(kv, `${P.item}${exam.id}`, exam);
  const ids = await listIds(kv);
  ids.push(exam.id);
  await persistList(kv, ids);
  return { ok: true, exam };
}

export async function updateDefinedExam(
  kv: KVNamespace,
  examId: string,
  input: { name?: string; sort_order?: number },
): Promise<
  | { ok: true; exam: DefinedExamRecord }
  | { ok: false; code: 'NOT_FOUND' | 'VALIDATION' | 'DUPLICATE' }
> {
  const row = await getDefinedExam(kv, examId);
  if (!row) return { ok: false, code: 'NOT_FOUND' };

  if (input.name !== undefined) {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 120) return { ok: false, code: 'VALIDATION' };
    if (nameTaken(await listDefinedExams(kv), name, row.school_year, row.id)) {
      return { ok: false, code: 'DUPLICATE' };
    }
    row.name = name;
  }
  if (input.sort_order !== undefined) {
    if (!validSortOrder(input.sort_order)) return { ok: false, code: 'VALIDATION' };
    row.sort_order = input.sort_order;
  }

  await putJson(kv, `${P.item}${examId}`, row);
  return { ok: true, exam: row };
}

/** Set when a defined exam is named on a successful publish. */
export async function markDefinedExamPublished(kv: KVNamespace, examId: string): Promise<void> {
  await kv.put(`${P.used}${examId}`, '1');
}

export async function deleteDefinedExam(
  kv: KVNamespace,
  examId: string,
): Promise<{ ok: true } | { ok: false; code: 'NOT_FOUND' | 'IN_USE' }> {
  const row = await getDefinedExam(kv, examId);
  if (!row) return { ok: false, code: 'NOT_FOUND' };
  if (await kv.get(`${P.used}${examId}`)) return { ok: false, code: 'IN_USE' };

  await deleteExamTimetables(kv, examId);
  await deleteExamGrades(kv, examId);
  await kv.delete(`${P.item}${examId}`);
  const ids = (await listIds(kv)).filter((id) => id !== examId);
  await persistList(kv, ids);
  return { ok: true };
}
