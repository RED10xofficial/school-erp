/** F33 — daily homework per class and subject, and what each family marked as seen or done (KV). */
import { getTodayStatusForStudent } from '../attendance/attendance-store';
import { todayIst } from '../fees/fees-store';
import { claimFiles, dropFiles, takeFiles, type FileRef } from '../files/file-store';
import type { ErasedPart, OpBudget } from '../retention/expire';
import { istDate, presentSince } from '../roster/placements';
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
import { deleteFollowUps, followUpsOf, readNote, saveMissed, saveNote } from './follow-up-store';

export type HomeworkMark = 'seen' | 'done';
export type HomeworkInput = { title: string; details: string; due_on: string };

type Homework = HomeworkInput & {
  id: string;
  created_at: string;
  updated_at: string | null;
  /** F47 */
  files?: FileRef[];
  /** F52 — when the teacher last wrote down who had not done it. */
  checked_at?: string;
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
  const [marks, followUps] =
    items.length > 0
      ? await Promise.all([
          Promise.all(students.map((s) => marksOf(kv, s.id))),
          Promise.all(students.map((s) => followUpsOf(kv, s.id))),
        ])
      : [[], []];
  return {
    ok: true as const,
    students: students.length,
    data: items.map(({ id, title, details, due_on, files, checked_at }) => ({
      id,
      title,
      details,
      due_on,
      files: files ?? [],
      checked: Boolean(checked_at),
      missed: followUps.filter((f) => f.missed.has(id)).length,
      notes: followUps.filter((f) => f.notes.has(id)).length,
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
  // Moved to a later day: what was missing is not late any more.
  const checked_at = input.due_on > today ? undefined : current?.checked_at;
  if (current?.checked_at && !checked_at) {
    const students = await listStudentsInDivision(kv, division_id);
    await Promise.all(students.map((s) => saveMissed(kv, s.id, current.id, false)));
  }
  const item: Homework = {
    id: current?.id ?? `hw_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`,
    ...input,
    created_at: current?.created_at ?? now,
    updated_at: current ? now : null,
    files,
    ...(checked_at ? { checked_at } : {}),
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

// --- Who has not done it (F52) ---

/** The children this homework was given to: not those who joined the class later (F41). */
const givenTo = (students: StudentRecord[], item: Homework) =>
  students.filter((s) => istDate(item.created_at) > presentSince(s));

async function ownHomework(kv: KVNamespace, userId: string, assignmentId: string, id: string) {
  const assignment = await ownAssignment(kv, userId, assignmentId);
  if (!assignment) return { ok: false as const, code: 'NOT_ASSIGNED' as const };
  const { division_id, subject_id } = assignment;
  const listed = (await classList(kv, division_id)).some((e) => e.id === id && e.subject_id === subject_id);
  const item = listed ? await getJson<Homework>(kv, itemKey(id)) : null;
  if (!item) return { ok: false as const, code: 'NOT_FOUND' as const };
  const students = givenTo(await listStudentsInDivision(kv, division_id), item);
  return { ok: true as const, item, students };
}

/** One homework with each child: what the family said, and whether the teacher found it missing. */
export async function homeworkCheck(kv: KVNamespace, userId: string, assignmentId: string, id: string) {
  const found = await ownHomework(kv, userId, assignmentId, id);
  if (!found.ok) return found;
  const { item, students } = found;
  const due = item.due_on <= todayIst();
  const children = await Promise.all(
    students.map(async (s) => {
      const [marks, followUp, note, day] = await Promise.all([
        marksOf(kv, s.id),
        followUpsOf(kv, s.id),
        readNote(kv, s.id, id),
        due ? getTodayStatusForStudent(kv, s, item.due_on) : null,
      ]);
      return {
        student_id: s.id,
        name: s.name,
        family: marks[id] ?? null,
        note: note?.text ?? null,
        missed: followUp.missed.has(id),
        // So that a child who was ill is not reported by mistake.
        away: day?.status === 'absent' || day?.status === 'leave',
      };
    }),
  );
  return {
    ok: true as const,
    data: {
      id,
      title: item.title,
      details: item.details,
      due_on: item.due_on,
      files: item.files ?? [],
      can_check: due,
      checked_at: item.checked_at ?? null,
      children: children.sort((a, b) => a.name.localeCompare(b.name)),
    },
  };
}

/** Saves who has not done it. `told` are the children marked now and not before. */
export async function saveCheck(
  kv: KVNamespace,
  userId: string,
  assignmentId: string,
  id: string,
  missed: string[],
): Promise<{ ok: true; told: string[] } | Fail<'NOT_ASSIGNED' | 'NOT_FOUND' | 'NOT_DUE' | 'BAD_CHILD'>> {
  const found = await ownHomework(kv, userId, assignmentId, id);
  if (!found.ok) return found;
  if (found.item.due_on > todayIst()) return { ok: false, code: 'NOT_DUE' };
  const now = new Set(missed);
  if (missed.some((studentId) => !found.students.some((s) => s.id === studentId))) {
    return { ok: false, code: 'BAD_CHILD' };
  }
  const before = await Promise.all(found.students.map(async (s) => (await followUpsOf(kv, s.id)).missed.has(id)));
  const changed = found.students.filter((s, i) => before[i] !== now.has(s.id));
  await Promise.all(changed.map((s) => saveMissed(kv, s.id, id, now.has(s.id))));
  const checked: Homework = { ...found.item, checked_at: new Date().toISOString() };
  await kv.put(itemKey(id), JSON.stringify(checked));
  return { ok: true, told: changed.filter((s) => now.has(s.id)).map((s) => s.id) };
}

async function classTeacherOf(kv: KVNamespace, userId: string) {
  const teacher = await findTeacherByUserId(kv, userId);
  return teacher ? findClassTeacherForTeacher(kv, teacher.id) : null;
}

export const isClassTeacher = async (kv: KVNamespace, userId: string) => (await classTeacherOf(kv, userId)) != null;

/** For the class teacher: children with homework missing in the last 30 days, in all subjects. */
export async function missedOverview(kv: KVNamespace, userId: string) {
  const own = await classTeacherOf(kv, userId);
  if (!own) return { ok: false as const, code: 'NO_CLASS' as const };
  const from = addDays(todayIst(), -TEACHER_DAYS_BACK);
  const entries = (await classList(kv, own.division_id)).filter((e) => e.due_on >= from && e.due_on <= todayIst());
  const [klass, division, items, students] = await Promise.all([
    getClass(kv, own.class_id),
    getDivision(kv, own.division_id),
    readItems(kv, entries),
    listStudentsInDivision(kv, own.division_id),
  ]);
  const checked = items.filter((item) => item.checked_at);
  const subjects = await subjectNames(kv, checked.map((item) => item.subject_id));
  const rows = await Promise.all(
    students.map(async (s) => {
      const { missed } = await followUpsOf(kv, s.id);
      const given = checked.filter((item) => istDate(item.created_at) > presentSince(s));
      const bySubject = new Map<string, number>();
      for (const item of given) {
        if (missed.has(item.id)) bySubject.set(item.subject_id, (bySubject.get(item.subject_id) ?? 0) + 1);
      }
      return {
        student_id: s.id,
        name: s.name,
        checked: given.length,
        missed: [...bySubject.values()].reduce((sum, n) => sum + n, 0),
        subjects: [...bySubject]
          .map(([subjectId, count]) => ({ name: subjects.get(subjectId) ?? '', count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      };
    }),
  );
  return {
    ok: true as const,
    data: {
      class_name: klass?.name ?? '',
      division_name: division?.name ?? '',
      days: TEACHER_DAYS_BACK,
      checked: checked.length,
      children: rows
        .filter((r) => r.missed > 0)
        .sort((a, b) => b.missed - a.missed || a.name.localeCompare(b.name)),
    },
  };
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
  const [subjects, { missed, notes }] = await Promise.all([
    subjectNames(kv, items.map((i) => i.subject_id)),
    followUpsOf(kv, studentId),
  ]);
  const texts = new Map(
    await Promise.all(
      items.filter((i) => notes.has(i.id)).map(async (i) => [i.id, (await readNote(kv, studentId, i.id))?.text] as const),
    ),
  );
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
      missed: missed.has(id),
      note: texts.get(id) ?? null,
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

/** F52 — a few words to the teacher about one homework; empty removes them. Either guardian. */
export async function noteHomework(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  id: string,
  text: string,
): Promise<{ ok: true } | Fail<'NOT_LINKED' | 'FROZEN' | 'NOT_FOUND'>> {
  const list = await childHomework(kv, userId, studentId);
  if (!list.ok) return list;
  const item = list.data.find((h) => h.id === id);
  if (!item) return { ok: false, code: 'NOT_FOUND' };
  await saveNote(kv, studentId, id, text);
  // Who writes about it has seen it.
  return text && !item.status ? markHomework(kv, userId, studentId, id, 'seen') : { ok: true };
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

/** The homework itself belongs to the class; only this child's marks and notes are erased. */
export async function eraseStudentHomework(
  kv: KVNamespace,
  studentId: string,
  budget: OpBudget,
): Promise<ErasedPart> {
  const followUps = await deleteFollowUps(kv, studentId, budget);
  if (!followUps.complete || !budget.take(2)) return { deleted: followUps.deleted, complete: false };
  const marks = Object.keys(await marksOf(kv, studentId)).length;
  await kv.delete(marksKey(studentId));
  return { deleted: followUps.deleted + marks, complete: true };
}
