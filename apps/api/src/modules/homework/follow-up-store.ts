/**
 * F52 — homework a child did not do, as the teacher saw it, and the family's note about one.
 *
 * One key for each, so teachers and guardians writing at the same time never overwrite each other.
 * KV deletes them itself after 60 days; the teacher's lists go back 30.
 */
import type { ErasedPart, OpBudget } from '../retention/expire';

const TTL_S = 60 * 24 * 60 * 60;

type Kind = 'missed' | 'note';
const childKeys = (studentId: string) => `homework:follow:${studentId}:`;
const key = (studentId: string, homeworkId: string, kind: Kind) => `${childKeys(studentId)}${homeworkId}:${kind}`;

async function keysOf(kv: KVNamespace, studentId: string): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const page: KVNamespaceListResult<unknown> = await kv.list({ prefix: childKeys(studentId), cursor });
    out.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/** The homework of this child that was missing, and that the family wrote a note about. */
export async function followUpsOf(kv: KVNamespace, studentId: string) {
  const ids: Record<Kind, Set<string>> = { missed: new Set(), note: new Set() };
  for (const name of await keysOf(kv, studentId)) {
    const [homeworkId, kind] = name.slice(childKeys(studentId).length).split(':') as [string, Kind];
    ids[kind].add(homeworkId);
  }
  return { missed: ids.missed, notes: ids.note };
}

export async function saveMissed(kv: KVNamespace, studentId: string, homeworkId: string, missed: boolean) {
  const name = key(studentId, homeworkId, 'missed');
  if (missed) await kv.put(name, '1', { expirationTtl: TTL_S });
  else await kv.delete(name);
}

export async function readNote(kv: KVNamespace, studentId: string, homeworkId: string) {
  const raw = await kv.get(key(studentId, homeworkId, 'note'));
  return raw ? (JSON.parse(raw) as { text: string }) : null;
}

/** Empty text removes the note. */
export async function saveNote(kv: KVNamespace, studentId: string, homeworkId: string, text: string) {
  const name = key(studentId, homeworkId, 'note');
  if (text) await kv.put(name, JSON.stringify({ text }), { expirationTtl: TTL_S });
  else await kv.delete(name);
}

/** F31. */
export async function deleteFollowUps(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  let deleted = 0;
  for (const name of await keysOf(kv, studentId)) {
    if (!budget.take(1)) return { deleted, complete: false };
    await kv.delete(name);
    deleted += 1;
  }
  return { deleted, complete: true };
}
