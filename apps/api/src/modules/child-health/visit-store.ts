/** F39 — sick-room visits, written by the office and read by the guardians. Ids start with the day. */
import { addDays, addToIndex, datedRows, indexedRows, newDatedId, purgeDated } from '../../lib/dated-keys';
import { withKeyLock } from '../../lib/key-lock';
import { nowIst, todayIst } from '../fees/fees-store';
import { deleteRecords, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import { getStudent } from '../roster/roster-store';

export const OUTCOMES = ['resting', 'class', 'home', 'doctor'] as const;

export type VisitInput = {
  /** HH:MM in India. */
  time: string;
  problem: string;
  /** What the school did. */
  action: string;
  outcome: (typeof OUTCOMES)[number];
};

export type Visit = VisitInput & {
  id: string;
  student_id: string;
  date: string;
  recorded_by: string;
};

/** A visit can be written down up to this many days later. */
export const MAX_DAYS_LATE = 7;
export const HISTORY_DAYS = 30;

const PREFIX = 'child-health:visit:';
const visitKey = (id: string) => `${PREFIX}${id}`;
const childKey = (studentId: string) => `child-health:visits:${studentId}`;

type Fail<C extends string> = { ok: false; code: C };

async function getVisit(kv: KVNamespace, id: string): Promise<Visit | null> {
  const raw = await kv.get(visitKey(id));
  return raw ? (JSON.parse(raw) as Visit) : null;
}

const newestFirst = (rows: Visit[]) =>
  rows.sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));

export const childVisits = async (kv: KVNamespace, studentId: string) =>
  newestFirst(await indexedRows<Visit>(kv, childKey(studentId), PREFIX));

export const visitsSince = async (kv: KVNamespace, from: string) =>
  newestFirst(await datedRows<Visit>(kv, PREFIX, from, todayIst()));

export async function addVisit(
  kv: KVNamespace,
  adminUserId: string,
  studentId: string,
  date: string,
  input: VisitInput,
): Promise<{ ok: true; id: string } | Fail<'NOT_FOUND' | 'BAD_TIME'>> {
  if ((await getStudent(kv, studentId))?.status !== 'active') return { ok: false, code: 'NOT_FOUND' };
  if (`${date}T${input.time}` > nowIst() || date < addDays(todayIst(), -MAX_DAYS_LATE)) {
    return { ok: false, code: 'BAD_TIME' };
  }
  return withKeyLock(childKey(studentId), async () => {
    const id = newDatedId(date);
    const visit: Visit = { ...input, id, student_id: studentId, date, recorded_by: adminUserId };
    await kv.put(visitKey(id), JSON.stringify(visit));
    await addToIndex(kv, childKey(studentId), id);
    return { ok: true as const, id };
  });
}

/** Corrects a visit, or fills in how it ended. The child and the day stay. */
export async function changeVisit(
  kv: KVNamespace,
  id: string,
  input: VisitInput,
): Promise<{ ok: true; student_id: string } | Fail<'NOT_FOUND' | 'BAD_TIME'>> {
  return withKeyLock(visitKey(id), async () => {
    const visit = await getVisit(kv, id);
    if (!visit) return { ok: false as const, code: 'NOT_FOUND' as const };
    if (`${visit.date}T${input.time}` > nowIst()) return { ok: false as const, code: 'BAD_TIME' as const };
    await kv.put(visitKey(id), JSON.stringify({ ...visit, ...input }));
    return { ok: true as const, student_id: visit.student_id };
  });
}

/** For a visit written down for the wrong child. */
export async function deleteVisit(kv: KVNamespace, id: string): Promise<{ ok: true; student_id: string } | Fail<'NOT_FOUND'>> {
  const visit = await getVisit(kv, id);
  if (!visit) return { ok: false, code: 'NOT_FOUND' };
  await withKeyLock(childKey(visit.student_id), () => dropFromIndex(kv, childKey(visit.student_id), [id]));
  await kv.delete(visitKey(id));
  return { ok: true, student_id: visit.student_id };
}

export const purgeVisits = (kv: KVNamespace, cutoff: string, budget: OpBudget) =>
  purgeDated(kv, PREFIX, childKey, cutoff, budget);

export async function eraseVisits(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(3)) return { deleted: 0, complete: false };
  const raw = await kv.get(childKey(studentId));
  const { done, complete } = await deleteRecords(kv, raw ? (JSON.parse(raw) as string[]) : [], visitKey, budget);
  if (complete) await kv.delete(childKey(studentId));
  else await dropFromIndex(kv, childKey(studentId), done);
  return { deleted: done.length, complete };
}
