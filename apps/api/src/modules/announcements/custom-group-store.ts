/**
 * F23 — named student lists the office saves once and announces to (football team, scholarship
 * students, a trip). Admin-only: parents never see that a group exists or what it is called.
 */
import { getStudent, type StudentRecord } from '../roster/roster-store';
import type { ErasedPart, OpBudget } from '../retention/expire';
import { deliveryCountsForStudents } from './announce-store';

export type CustomGroupRecord = {
  id: string;
  name: string;
  student_ids: string[];
  created_at: string;
  updated_at: string;
};

const P = {
  item: (id: string) => `announce:group:${id}`,
  list: 'announce:group-ids',
};

export const GROUP_NAME_MAX = 80;
export const GROUP_MEMBERS_MAX = 500;

type Invalid = { ok: false; code: 'UNPROCESSABLE' | 'NAME_TAKEN' };

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function listIds(kv: KVNamespace): Promise<string[]> {
  return (await getJson<string[]>(kv, P.list)) ?? [];
}

export async function getCustomGroup(kv: KVNamespace, id: string): Promise<CustomGroupRecord | null> {
  return getJson<CustomGroupRecord>(kv, P.item(id));
}

export async function listCustomGroups(kv: KVNamespace): Promise<CustomGroupRecord[]> {
  const rows = await Promise.all((await listIds(kv)).map((id) => getCustomGroup(kv, id)));
  return rows
    .filter((row): row is CustomGroupRecord => row != null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function parseName(
  kv: KVNamespace,
  value: unknown,
  ownId?: string,
): Promise<{ ok: true; name: string } | Invalid> {
  if (typeof value !== 'string') return { ok: false, code: 'UNPROCESSABLE' };
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name || name.length > GROUP_NAME_MAX) return { ok: false, code: 'UNPROCESSABLE' };
  const taken = (await listCustomGroups(kv)).some(
    (g) => g.id !== ownId && g.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
  );
  return taken ? { ok: false, code: 'NAME_TAKEN' } : { ok: true, name };
}

async function parseMembers(
  kv: KVNamespace,
  value: unknown,
): Promise<{ ok: true; student_ids: string[] } | Invalid> {
  if (!Array.isArray(value) || !value.every((id): id is string => typeof id === 'string')) {
    return { ok: false, code: 'UNPROCESSABLE' };
  }
  const ids = [...new Set(value)];
  if (ids.length === 0 || ids.length > GROUP_MEMBERS_MAX) return { ok: false, code: 'UNPROCESSABLE' };
  const students = await studentsByIds(kv, ids);
  return students.length === ids.length
    ? { ok: true, student_ids: ids }
    : { ok: false, code: 'UNPROCESSABLE' };
}

export async function studentsByIds(kv: KVNamespace, ids: string[]): Promise<StudentRecord[]> {
  const rows = await Promise.all(ids.map((id) => getStudent(kv, id)));
  return rows.filter((row): row is StudentRecord => row != null);
}

export async function createCustomGroup(
  kv: KVNamespace,
  input: { name?: unknown; student_ids?: unknown },
): Promise<{ ok: true; group: CustomGroupRecord } | Invalid> {
  const name = await parseName(kv, input.name);
  if (!name.ok) return name;
  const members = await parseMembers(kv, input.student_ids);
  if (!members.ok) return members;
  const now = new Date().toISOString();
  const group: CustomGroupRecord = {
    id: `grp_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
    name: name.name,
    student_ids: members.student_ids,
    created_at: now,
    updated_at: now,
  };
  await kv.put(P.item(group.id), JSON.stringify(group));
  await kv.put(P.list, JSON.stringify([...(await listIds(kv)), group.id]));
  return { ok: true, group };
}

export async function updateCustomGroup(
  kv: KVNamespace,
  id: string,
  input: { name?: unknown; student_ids?: unknown },
): Promise<{ ok: true; group: CustomGroupRecord } | Invalid | { ok: false; code: 'NOT_FOUND' }> {
  const group = await getCustomGroup(kv, id);
  if (!group) return { ok: false, code: 'NOT_FOUND' };
  const next = { ...group, updated_at: new Date().toISOString() };
  if (input.name !== undefined) {
    const name = await parseName(kv, input.name, id);
    if (!name.ok) return name;
    next.name = name.name;
  }
  if (input.student_ids !== undefined) {
    const members = await parseMembers(kv, input.student_ids);
    if (!members.ok) return members;
    next.student_ids = members.student_ids;
  }
  await kv.put(P.item(id), JSON.stringify(next));
  return { ok: true, group: next };
}

/** Announcements already sent keep their own copy of the name and members, so they are unaffected. */
export async function deleteCustomGroup(kv: KVNamespace, id: string): Promise<boolean> {
  if (!(await getCustomGroup(kv, id))) return false;
  await kv.put(P.list, JSON.stringify((await listIds(kv)).filter((row) => row !== id)));
  await kv.delete(P.item(id));
  return true;
}

/** Counts only: how many students are in the group and how many guardians would get a notice. */
export async function previewCustomGroup(kv: KVNamespace, id: string) {
  const group = await getCustomGroup(kv, id);
  if (!group) return null;
  const students = await studentsByIds(kv, group.student_ids);
  const counts = await deliveryCountsForStudents(kv, students);
  return {
    student_count: students.length,
    deliverable_count: counts.delivered,
    skipped_count: counts.skipped,
  };
}

/** F31 — takes a child out of every saved group. */
export async function eraseStudentFromGroups(
  kv: KVNamespace,
  studentId: string,
  budget: OpBudget,
): Promise<ErasedPart> {
  const ids = await listIds(kv);
  if (!budget.take(1 + ids.length * 2)) return { deleted: 0, complete: false };
  let deleted = 0;
  for (const group of await listCustomGroups(kv)) {
    if (!group.student_ids.includes(studentId)) continue;
    const next = { ...group, student_ids: group.student_ids.filter((id) => id !== studentId) };
    await kv.put(P.item(group.id), JSON.stringify(next));
    deleted += 1;
  }
  return { deleted, complete: true };
}
