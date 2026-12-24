import { deleteExamTimetables } from '../exams/exam-timetable-store';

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

/** ponytail: single school-year string; upgrade path = env/config override */
export function currentSchoolYear(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const start = m >= 5 ? y : y - 1;
  const end = (start + 1) % 100;
  return `${start}-${String(end).padStart(2, '0')}`;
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
  const school_year = currentSchoolYear();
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
  await kv.delete(`${P.item}${examId}`);
  const ids = (await listIds(kv)).filter((id) => id !== examId);
  await persistList(kv, ids);
  return { ok: true };
}
