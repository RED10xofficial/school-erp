/** Helpers for deleting expired records without exceeding the KV operations allowed per run. */

export class OpBudget {
  constructor(private left: number) {}

  get remaining(): number {
    return this.left;
  }

  /** False when there is not enough left; the work then waits for the next run. */
  take(ops: number): boolean {
    if (this.left < ops) return false;
    this.left -= ops;
    return true;
  }
}

/** Read, delete, and rewriting up to one index of its own. */
const OPS_PER_ITEM = 4;

export type Expired<T> = {
  /** Every id to drop from the index, including ids whose record was already gone. */
  ids: string[];
  rows: T[];
  /** False when the budget ran out first. */
  complete: boolean;
};

/**
 * Collects expired records. `ids` must be oldest first by `createdAt`: the scan stops at the first
 * record created after the cutoff. `keepUntil` may keep an older record for longer.
 */
export async function collectExpired<T>(
  kv: KVNamespace,
  ids: string[],
  keyOf: (id: string) => string,
  createdAt: (row: T) => string,
  cutoff: string,
  budget: OpBudget,
  keepUntil: (row: T) => string = createdAt,
): Promise<Expired<T>> {
  const out: Expired<T> = { ids: [], rows: [], complete: true };
  for (const id of ids) {
    if (!budget.take(OPS_PER_ITEM)) return { ...out, complete: false };
    const raw = await kv.get(keyOf(id));
    const row = raw ? (JSON.parse(raw) as T) : null;
    if (row && createdAt(row) >= cutoff) break;
    if (row && keepUntil(row) >= cutoff) continue;
    out.ids.push(id);
    if (row) out.rows.push(row);
  }
  return out;
}

/** Removes ids from a stored id list. Reads it again first, so ids added meanwhile are kept. */
export async function dropFromIndex(kv: KVNamespace, key: string, ids: Iterable<string>): Promise<string[]> {
  const gone = new Set(ids);
  const raw = await kv.get(key);
  const current = raw ? (JSON.parse(raw) as string[]) : [];
  const next = current.filter((id) => !gone.has(id));
  if (next.length !== current.length) await kv.put(key, JSON.stringify(next));
  return next;
}

export type ErasedPart = { deleted: number; complete: boolean };

/** Deletes records by id until the budget ends; `done` lists the ids that are gone. */
export async function deleteRecords(
  kv: KVNamespace,
  ids: string[],
  keyOf: (id: string) => string,
  budget: OpBudget,
): Promise<{ done: string[]; complete: boolean }> {
  const done: string[] = [];
  for (const id of ids) {
    if (!budget.take(1)) return { done, complete: false };
    await kv.delete(keyOf(id));
    done.push(id);
  }
  return { done, complete: true };
}
