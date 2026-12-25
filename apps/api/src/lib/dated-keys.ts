/**
 * Records whose id starts with a date (`2026-06-30_…`), so one day or month is read with a prefix
 * and the oldest come first. Each child also has an index with the ids of its own records.
 */
import { dropFromIndex, type ErasedPart, type OpBudget } from '../modules/retention/expire';

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

export const newDatedId = (date: string) => `${date}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

/** Records dated from `from` to `to`, both included. */
export async function datedRows<T>(kv: KVNamespace, prefix: string, from: string, to: string): Promise<T[]> {
  const ids: string[] = [];
  const months = new Set([to.slice(0, 7)]);
  for (let day = from; day < to; day = addDays(day, 28)) months.add(day.slice(0, 7));
  for (const month of months) {
    let cursor: string | undefined;
    do {
      const page: KVNamespaceListResult<unknown> = await kv.list({ prefix: `${prefix}${month}`, cursor });
      for (const { name } of page.keys) {
        const id = name.slice(prefix.length);
        if (id.slice(0, 10) >= from && id.slice(0, 10) <= to) ids.push(id);
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  }
  const raw = await Promise.all(ids.map((id) => kv.get(`${prefix}${id}`)));
  return raw.flatMap((r) => (r ? [JSON.parse(r) as T] : []));
}

/** The child's own records, as listed in its index. */
export async function indexedRows<T>(kv: KVNamespace, indexKey: string, prefix: string): Promise<T[]> {
  const index = await kv.get(indexKey);
  const ids = index ? (JSON.parse(index) as string[]) : [];
  const raw = await Promise.all(ids.map((id) => kv.get(`${prefix}${id}`)));
  return raw.flatMap((r) => (r ? [JSON.parse(r) as T] : []));
}

export async function addToIndex(kv: KVNamespace, indexKey: string, id: string): Promise<void> {
  const index = await kv.get(indexKey);
  await kv.put(indexKey, JSON.stringify([id, ...(index ? (JSON.parse(index) as string[]) : [])]));
}

/** Deletes records dated before the cutoff, for the nightly clean-up. */
export async function purgeDated(
  kv: KVNamespace,
  prefix: string,
  indexKeyOf: (ownerId: string) => string,
  cutoff: string,
  budget: OpBudget,
  owner: 'student_id' | 'teacher_id' = 'student_id',
): Promise<ErasedPart> {
  const before = cutoff.slice(0, 10);
  let deleted = 0;
  let cursor: string | undefined;
  do {
    if (!budget.take(1)) return { deleted, complete: false };
    const page: KVNamespaceListResult<unknown> = await kv.list({ prefix, cursor });
    for (const { name } of page.keys) {
      const id = name.slice(prefix.length);
      if (id.slice(0, 10) >= before) return { deleted, complete: true };
      if (!budget.take(4)) return { deleted, complete: false };
      const raw = await kv.get(name);
      if (raw) await dropFromIndex(kv, indexKeyOf((JSON.parse(raw) as Record<string, string>)[owner]!), [id]);
      await kv.delete(name);
      deleted += 1;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return { deleted, complete: true };
}
