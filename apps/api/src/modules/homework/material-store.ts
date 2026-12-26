/**
 * F59 — notes and worksheets of one class and subject, for every family of the class. They stay
 * with the class: the next teacher has them too, and can remove them.
 */
import { withKeyLock } from '../../lib/key-lock';
import { schoolNow } from '../fees/fees-store';
import { claimFiles, dropFiles, takeFiles, type FileRef } from '../files/file-store';
import type { ErasedPart, OpBudget } from '../retention/expire';
import { getStudent, getSubject, linkedContactStudentView } from '../roster/roster-store';
import { ownAssignment, teachesSubject } from './homework-store';

export type Material = { id: string; title: string; note: string; files: FileRef[]; added_at: string };
type Place = { division_id: string; subject_id: string };

export const MAX_MATERIALS = 60;
const ALL = 'materials:';
const listKey = ({ division_id, subject_id }: Place) => `${ALL}${division_id}:${subject_id}`;

const fail = <C extends string>(code: C): { ok: false; code: C } => ({ ok: false, code });

async function readList(kv: KVNamespace, key: string): Promise<Material[]> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as Material[]) : [];
}

const saveList = (kv: KVNamespace, key: string, items: Material[]) =>
  items.length > 0 ? kv.put(key, JSON.stringify(items)) : kv.delete(key);

async function keysOf(kv: KVNamespace, prefix: string): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const page: KVNamespaceListResult<unknown> = await kv.list({ prefix, cursor });
    out.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/** Newest first. */
export async function teacherMaterials(kv: KVNamespace, userId: string, assignmentId: string) {
  const place = await ownAssignment(kv, userId, assignmentId);
  return place ? { ok: true as const, data: await readList(kv, listKey(place)) } : fail('NOT_ASSIGNED');
}

export async function addMaterial(
  kv: KVNamespace,
  userId: string,
  assignmentId: string,
  input: { title: string; note: string; file_ids: string[] },
) {
  const place = await ownAssignment(kv, userId, assignmentId);
  if (!place) return fail('NOT_ASSIGNED');
  const { division_id, subject_id } = place;
  const key = listKey(place);
  return withKeyLock(key, async () => {
    const items = await readList(kv, key);
    if (items.length >= MAX_MATERIALS) return fail('TOO_MANY');
    const files = await takeFiles(kv, userId, input.file_ids);
    if (!files?.length) return fail('BAD_FILES');
    const { title, note } = input;
    const item: Material = {
      id: `mat_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`,
      title,
      note,
      files,
      added_at: schoolNow().toISOString(),
    };
    await kv.put(key, JSON.stringify([item, ...items]));
    await claimFiles(kv, files, { kind: 'material', id: item.id, division_id, subject_id });
    return { ok: true as const, id: item.id, division_id, subject_id };
  });
}

export async function removeMaterial(kv: KVNamespace, userId: string, assignmentId: string, id: string) {
  const place = await ownAssignment(kv, userId, assignmentId);
  if (!place) return fail('NOT_ASSIGNED');
  const key = listKey(place);
  return withKeyLock(key, async () => {
    const items = await readList(kv, key);
    const item = items.find((i) => i.id === id);
    if (!item) return fail('NOT_FOUND');
    await saveList(kv, key, items.filter((i) => i !== item));
    await dropFiles(kv, item.files);
    return { ok: true as const };
  });
}

/** For the class the child is in now, by subject. */
export async function childMaterials(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const prefix = `${ALL}${(await getStudent(kv, studentId))!.division_id}:`;
  const data = await Promise.all(
    (await keysOf(kv, prefix)).map(async (key) => {
      const subject_id = key.slice(prefix.length);
      const [subject, items] = await Promise.all([getSubject(kv, subject_id), readList(kv, key)]);
      return { subject_id, subject_name: subject?.name ?? '', items };
    }),
  );
  return { ok: true as const, data: data.sort((a, b) => a.subject_name.localeCompare(b.subject_name)) };
}

export async function mayOpenMaterial(
  kv: KVNamespace,
  who: { userId: string; activeMode: string | null },
  /** The child the parent has open. */
  studentId: string | null,
  owner: Place & { id: string },
  fileId: string,
): Promise<boolean> {
  const item = (await readList(kv, listKey(owner))).find((i) => i.id === owner.id);
  if (!item?.files.some((f) => f.id === fileId)) return false;
  if (who.activeMode === 'Teacher') return teachesSubject(kv, who.userId, owner);
  if (who.activeMode !== 'LinkedContact' || !studentId) return false;
  if (!(await linkedContactStudentView(kv, who.userId, studentId)).ok) return false;
  return (await getStudent(kv, studentId))?.division_id === owner.division_id;
}

/** Deletes material added before the cutoff, with its files. Kept as long as homework. */
export async function purgeMaterials(kv: KVNamespace, cutoff: string, budget: OpBudget): Promise<ErasedPart> {
  let deleted = 0;
  if (!budget.take(1)) return { deleted, complete: false };
  for (const key of await keysOf(kv, ALL)) {
    if (!budget.take(1)) return { deleted, complete: false };
    if ((await readList(kv, key)).every((i) => i.added_at >= cutoff)) continue;
    // One write for each paper, read again so that one added meanwhile is kept.
    if (!budget.take(MAX_MATERIALS + 2)) return { deleted, complete: false };
    await withKeyLock(key, async () => {
      const items = await readList(kv, key);
      const expired = items.filter((i) => i.added_at < cutoff);
      await saveList(kv, key, items.filter((i) => i.added_at >= cutoff));
      for (const item of expired) await dropFiles(kv, item.files);
      deleted += expired.length;
    });
  }
  return { deleted, complete: true };
}
