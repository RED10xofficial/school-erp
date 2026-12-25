/** F33 — daily homework per class and subject, and what each family marked as seen or done (KV). */
import { todayIst } from '../fees/fees-store';
import { claimFiles, dropFiles, takeFiles, type FileRef } from '../files/file-store';
import type { ErasedPart, OpBudget } from '../retention/expire';
import { istDate, presentSince } from '../roster/placements';
import {
  findTeacherByUserId,
  getClass,
  getDivision,
  getStudent,
  getSubject,
  linkedContactStudentView,
  listStudentsInDivision,
  listTeachingAssignments,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';

export type HomeworkMark = 'seen' | 'done';
export type HomeworkInput = { title: string; details: string; due_on: string };

type Homework = HomeworkInput & {
  id: string;
  created_at: string;
  updated_at: string | null;
  /** F47 */
  files?: FileRef[];
};
/** Kept in the class list, so one read finds what is due without opening every homework. */
type Entry = { id: string; subject_id: string; due_on: string };
/** One record per child: a whole class answers on the same evening, and KV has no transactions. */
type Marks = Record<string, HomeworkMark>;

const itemKey = (id: string) => `homework:item:${id}`;
const DIVISION = 'homework:division:';
const listKey = (divisionId: string) => `${DIVISION}${divisionId}`;
const marksKey = (studentId: string) => `homework:student:${studentId}`;

const DAY_MS = 24 * 60 * 60 * 1000;
const PARENT_DAYS_BACK = 14;
const TEACHER_DAYS_BACK = 30;
const MAX_DAYS_AHEAD = 180;
/** Marks of a child who left the class go by themselves; each new mark starts the time again. */
const MARKS_TTL_S = 400 * 24 * 60 * 60;

const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

const classList = async (kv: KVNamespace, divisionId: string) =>
  (await getJson<Entry[]>(kv, listKey(divisionId))) ?? [];
const marksOf = async (kv: KVNamespace, studentId: string) => (await getJson<Marks>(kv, marksKey(studentId))) ?? {};

async function readItems(kv: KVNamespace, entries: Entry[]) {
  const rows = await Promise.all(
    entries.map(async (entry) => {
      const item = await getJson<Homework>(kv, itemKey(entry.id));
      return item && { ...item, subject_id: entry.subject_id };
    }),
  );
  return rows.filter((row) => row !== null).sort((a, b) => a.due_on.localeCompare(b.due_on));
}

async function subjectNames(kv: KVNamespace, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  const names = await Promise.all(unique.map(async (id) => (await getSubject(kv, id))?.name ?? ''));
  return new Map(unique.map((id, i) => [id, names[i]!]));
}

// --- Teacher ---

/** The classes and subjects this teacher teaches now. After a handover the new teacher has them. */
async function ownAssignments(kv: KVNamespace, userId: string): Promise<TeachingAssignmentRecord[]> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return [];
  const today = todayIst();
  return (await listTeachingAssignments(kv)).filter(
    (a) => a.teacher_id === teacher.id && (a.ends_on == null || a.ends_on >= today),
  );
}

export async function teacherClasses(kv: KVNamespace, userId: string) {
  const assignments = await ownAssignments(kv, userId);
  const subjects = await subjectNames(kv, assignments.map((a) => a.subject_id));
  return Promise.all(
    assignments.map(async (a) => {
      const [klass, division] = await Promise.all([getClass(kv, a.class_id), getDivision(kv, a.division_id)]);
      return {
        assignment_id: a.id,
        class_name: klass?.name ?? '',
        division_name: division?.name ?? '',
        subject_name: subjects.get(a.subject_id) ?? '',
      };
    }),
  );
}

type Fail<Code extends string> = { ok: false; code: Code };

export async function ownAssignment(kv: KVNamespace, userId: string, assignmentId: string) {
  return (await ownAssignments(kv, userId)).find((a) => a.id === assignmentId) ?? null;
}

/** Homework for one class and subject, with how many families have seen or finished it. */
export async function teacherHomework(kv: KVNamespace, userId: string, assignmentId: string) {
  const assignment = await ownAssignment(kv, userId, assignmentId);
  if (!assignment) return { ok: false as const, code: 'NOT_ASSIGNED' as const };
  const from = addDays(todayIst(), -TEACHER_DAYS_BACK);
  const entries = (await classList(kv, assignment.division_id)).filter(
    (e) => e.subject_id === assignment.subject_id && e.due_on >= from,
  );
  const [items, students] = await Promise.all([
    readItems(kv, entries),
    listStudentsInDivision(kv, assignment.division_id),
  ]);
  const marks = items.length > 0 ? await Promise.all(students.map((s) => marksOf(kv, s.id))) : [];
  return {
    ok: true as const,
    students: students.length,
    data: items.map(({ id, title, details, due_on, files }) => ({
      id,
      title,
      details,
      due_on,
      files: files ?? [],
      // Done counts as seen too.
      seen: marks.filter((m) => m[id]).length,
      done: marks.filter((m) => m[id] === 'done').length,
    })),
  };
}

/** F47 — the files of homework in a class and subject this teacher has now. */
export async function teacherHomeworkFiles(kv: KVNamespace, userId: string, id: string): Promise<FileRef[]> {
  for (const { division_id, subject_id } of await ownAssignments(kv, userId)) {
    if ((await classList(kv, division_id)).some((e) => e.id === id && e.subject_id === subject_id)) {
      return (await getJson<Homework>(kv, itemKey(id)))?.files ?? [];
    }
  }
  return [];
}

type SaveFailure = Fail<'NOT_ASSIGNED' | 'NOT_FOUND' | 'BAD_DUE_DATE' | 'BAD_FILES'>;

/** Creates homework, or changes it when `id` is given. */
export async function saveHomework(
  kv: KVNamespace,
  userId: string,
  assignmentId: string,
  { file_ids, ...input }: HomeworkInput & { file_ids?: string[] },
  id?: string,
): Promise<{ ok: true; id: string } | SaveFailure> {
  const assignment = await ownAssignment(kv, userId, assignmentId);
  if (!assignment) return { ok: false, code: 'NOT_ASSIGNED' };
  const { division_id, subject_id } = assignment;
  const entries = await classList(kv, division_id);
  const entry = id ? entries.find((e) => e.id === id && e.subject_id === subject_id) : undefined;
  const current = entry ? await getJson<Homework>(kv, itemKey(entry.id)) : null;
  if (id && !current) return { ok: false, code: 'NOT_FOUND' };

  const today = todayIst();
  // Text can still be corrected after the due date has passed.
  if (input.due_on !== current?.due_on && (input.due_on < today || input.due_on > addDays(today, MAX_DAYS_AHEAD))) {
    return { ok: false, code: 'BAD_DUE_DATE' };
  }
  // An older app does not send files; changing the text there must not remove them.
  const before = current?.files ?? [];
  const files = file_ids ? await takeFiles(kv, userId, file_ids, before) : before;
  if (!files) return { ok: false, code: 'BAD_FILES' };
  const now = new Date().toISOString();
  const item: Homework = {
    id: current?.id ?? `hw_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`,
    ...input,
    created_at: current?.created_at ?? now,
    updated_at: current ? now : null,
    files,
  };
  await kv.put(itemKey(item.id), JSON.stringify(item));
  if (item.due_on !== entry?.due_on) {
    const next = entries.filter((e) => e.id !== item.id);
    next.push({ id: item.id, subject_id, due_on: item.due_on });
    await kv.put(listKey(division_id), JSON.stringify(next));
  }
  await claimFiles(kv, files, { kind: 'homework', id: item.id }, before);
  return { ok: true, id: item.id };
}

export async function removeHomework(
  kv: KVNamespace,
  userId: string,
  assignmentId: string,
  id: string,
): Promise<{ ok: true } | Fail<'NOT_ASSIGNED' | 'NOT_FOUND'>> {
  const assignment = await ownAssignment(kv, userId, assignmentId);
  if (!assignment) return { ok: false, code: 'NOT_ASSIGNED' };
  const entries = await classList(kv, assignment.division_id);
  if (!entries.some((e) => e.id === id && e.subject_id === assignment.subject_id)) {
    return { ok: false, code: 'NOT_FOUND' };
  }
  const item = await getJson<Homework>(kv, itemKey(id));
  await kv.put(listKey(assignment.division_id), JSON.stringify(entries.filter((e) => e.id !== id)));
  await kv.delete(itemKey(id));
  await dropFiles(kv, item?.files);
  return { ok: true };
}

// --- Parent ---

export async function childHomework(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };
  const from = addDays(todayIst(), -PARENT_DAYS_BACK);
  const [entries, marks] = await Promise.all([classList(kv, student.division_id), marksOf(kv, studentId)]);
  // F41: not what was given to last year's children of this class.
  const since = presentSince(student);
  const items = (await readItems(kv, entries.filter((e) => e.due_on >= from))).filter(
    (item) => istDate(item.created_at) > since,
  );
  const subjects = await subjectNames(kv, items.map((i) => i.subject_id));
  return {
    ok: true as const,
    data: items.map(({ id, title, details, due_on, subject_id, files, created_at }) => ({
      id,
      title,
      details,
      due_on,
      files: files ?? [],
      subject_name: subjects.get(subject_id) ?? '',
      status: marks[id] ?? null,
      created_at,
    })),
  };
}

export async function markHomework(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  id: string,
  status: HomeworkMark,
): Promise<{ ok: true } | Fail<'NOT_LINKED' | 'FROZEN' | 'NOT_FOUND'>> {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const student = await getStudent(kv, studentId);
  const current = new Set((await classList(kv, student?.division_id ?? '')).map((e) => e.id));
  if (!current.has(id)) return { ok: false, code: 'NOT_FOUND' };
  const marks = await marksOf(kv, studentId);
  // Marks for homework that has been removed go too.
  const kept = Object.fromEntries(Object.entries(marks).filter(([key]) => current.has(key)));
  await kv.put(marksKey(studentId), JSON.stringify({ ...kept, [id]: status }), { expirationTtl: MARKS_TTL_S });
  return { ok: true };
}

// --- Retention (F29) and erasure (F31) ---

/** Deletes homework due before the cutoff, with its files. */
export async function purgeHomework(kv: KVNamespace, cutoff: string, budget: OpBudget): Promise<ErasedPart> {
  const before = cutoff.slice(0, 10);
  let deleted = 0;
  let cursor: string | undefined;
  do {
    if (!budget.take(1)) return { deleted, complete: false };
    const page = await kv.list({ prefix: DIVISION, cursor });
    for (const { name } of page.keys) {
      if (!budget.take(2)) return { deleted, complete: false };
      const expired = ((await getJson<Entry[]>(kv, name)) ?? []).filter((e) => e.due_on < before);
      const gone = new Set<string>();
      for (const { id } of expired) {
        if (!budget.take(3)) break;
        const item = await getJson<Homework>(kv, itemKey(id));
        await kv.delete(itemKey(id));
        await dropFiles(kv, item?.files);
        gone.add(id);
      }
      if (gone.size > 0) {
        // Read again, so homework posted meanwhile is kept.
        const latest = (await getJson<Entry[]>(kv, name)) ?? [];
        await kv.put(name, JSON.stringify(latest.filter((e) => !gone.has(e.id))));
        deleted += gone.size;
      }
      if (gone.size < expired.length) return { deleted, complete: false };
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return { deleted, complete: true };
}

/** The homework itself belongs to the class; only this child's marks are erased. */
export async function eraseStudentHomework(
  kv: KVNamespace,
  studentId: string,
  budget: OpBudget,
): Promise<ErasedPart> {
  if (!budget.take(2)) return { deleted: 0, complete: false };
  const deleted = Object.keys(await marksOf(kv, studentId)).length;
  await kv.delete(marksKey(studentId));
  return { deleted, complete: true };
}
