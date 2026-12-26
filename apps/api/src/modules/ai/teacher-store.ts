/**
 * F61 — what a teacher does with AI help: hiding or correcting what a parent is told about a
 * subject, and recording which topics a class found hard.
 */
import { withKeyLock } from '../../lib/key-lock';
import { listDefinedExams } from '../marks/defined-exam-store';
import { listAssignmentMarks } from '../marks/marks-entry-keys';
import type { ErasedPart, OpBudget } from '../retention/expire';
import { listStudentsInDivision } from '../roster/roster-store';
import type { Band } from './provider';
import { markBand } from './signals';

/** Kept per child, so erasing a child is one delete. Keyed by assignment inside. */
export type Correction = { hidden: boolean; note: string; updated_at: string };
export type Corrections = Record<string, Correction>;

/** Topic results hold counts only: which child struggled is not stored (DPDP: keep the least). */
export type TopicResult = { id: string; topic: string; struggled: number; total: number; added_at: string };

export const MAX_TOPICS = 60;
const noteKey = (studentId: string) => `ai:note:${studentId}`;
const topicKey = (assignmentId: string) => `ai:topics:${assignmentId}`;

async function readJson<T>(kv: KVNamespace, key: string, empty: T): Promise<T> {
  const raw = await kv.get(key, { type: 'text' });
  return raw ? (JSON.parse(raw) as T) : empty;
}

export const correctionsFor = (kv: KVNamespace, studentId: string) =>
  readJson<Corrections>(kv, noteKey(studentId), {});

/** Not hidden and no note removes the entry. */
export async function setCorrection(
  kv: KVNamespace,
  studentId: string,
  assignmentId: string,
  input: { hidden: boolean; note: string },
): Promise<void> {
  const key = noteKey(studentId);
  await withKeyLock(key, async () => {
    const all = await readJson<Corrections>(kv, key, {});
    if (input.hidden || input.note) all[assignmentId] = { ...input, updated_at: new Date().toISOString() };
    else delete all[assignmentId];
    if (Object.keys(all).length > 0) await kv.put(key, JSON.stringify(all));
    else await kv.delete(key);
  });
}

export async function eraseStudentAiNotes(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(2)) return { deleted: 0, complete: false };
  const count = Object.keys(await correctionsFor(kv, studentId)).length;
  await kv.delete(noteKey(studentId));
  return { deleted: count, complete: true };
}

/** Each child of the class with the level a parent would be told for this subject. */
export async function classInsights(
  kv: KVNamespace,
  assignment: { id: string; division_id: string },
) {
  const students = (await listStudentsInDivision(kv, assignment.division_id)).filter((s) => s.status === 'active');
  const exams = await listDefinedExams(kv);
  const marks = await listAssignmentMarks(
    kv,
    assignment.id,
    students.map((s) => s.id),
    exams.map((e) => e.id),
  );
  const rows = await Promise.all(
    students.map(async (s) => {
      let latest: (typeof marks)[number] | null = null;
      for (const mark of marks) {
        if (mark.student_id !== s.id || mark.status !== 'published' || !mark.published_at) continue;
        if (!latest || mark.published_at > latest.published_at!) latest = mark;
      }
      const band: Band | null = latest?.score == null ? null : markBand(latest.score);
      const correction = (await correctionsFor(kv, s.id))[assignment.id];
      return {
        student_id: s.id,
        name: s.name,
        band,
        hidden: correction?.hidden ?? false,
        note: correction?.note ?? '',
      };
    }),
  );
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

/** Hardest first: the larger share of the class that struggled. */
export async function topicResults(kv: KVNamespace, assignmentId: string): Promise<TopicResult[]> {
  const items = await readJson<TopicResult[]>(kv, topicKey(assignmentId), []);
  return items.sort((a, b) => b.struggled / b.total - a.struggled / a.total || b.added_at.localeCompare(a.added_at));
}

/** A topic entered again replaces its earlier result. False when the list is full. */
export async function saveTopic(
  kv: KVNamespace,
  assignmentId: string,
  input: { topic: string; struggled: number; total: number },
): Promise<boolean> {
  const key = topicKey(assignmentId);
  return withKeyLock(key, async () => {
    const items = await readJson<TopicResult[]>(kv, key, []);
    const rest = items.filter((i) => i.topic.toLowerCase() !== input.topic.toLowerCase());
    if (rest.length >= MAX_TOPICS) return false;
    const id = `top_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;
    await kv.put(key, JSON.stringify([...rest, { ...input, id, added_at: new Date().toISOString() }]));
    return true;
  });
}

export async function removeTopic(kv: KVNamespace, assignmentId: string, id: string): Promise<void> {
  const key = topicKey(assignmentId);
  await withKeyLock(key, async () => {
    const items = await readJson<TopicResult[]>(kv, key, []);
    await kv.put(key, JSON.stringify(items.filter((i) => i.id !== id)));
  });
}
