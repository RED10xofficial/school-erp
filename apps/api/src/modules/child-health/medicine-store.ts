/**
 * F39 — a guardian lets the school give a medicine between two days, and the office records each
 * dose. Ids start with the last day, so the medicines still running are read by month.
 */
import { addDays, addToIndex, datedRows, indexedRows, newDatedId, purgeDated } from '../../lib/dated-keys';
import { withKeyLock } from '../../lib/key-lock';
import { nowIst, todayIst } from '../fees/fees-store';
import { deleteRecords, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import { getLinkedContact, getStudent, linksForStudent } from '../roster/roster-store';

export type Dose = { id: string; date: string; time: string; note: string; recorded_by: string };

export type MedicineInput = {
  name: string;
  dose: string;
  /** In the guardian's words, such as "after lunch". */
  when: string;
  note: string;
  start: string;
  end: string;
};

export type Medicine = MedicineInput & {
  id: string;
  student_id: string;
  /** The guardian who gave the permission. */
  contact_id: string;
  created_at: string;
  stopped_on: string | null;
  doses: Dose[];
};

export const MAX_START_AHEAD = 30;
export const MAX_DAYS = 90;
const MAX_OPEN = 10;

const PREFIX = 'child-health:medicine:';
const medicineKey = (id: string) => `${PREFIX}${id}`;
const childKey = (studentId: string) => `child-health:medicines:${studentId}`;

type Fail<C extends string> = { ok: false; code: C };

async function getMedicine(kv: KVNamespace, id: string): Promise<Medicine | null> {
  const raw = await kv.get(medicineKey(id));
  return raw ? (JSON.parse(raw) as Medicine) : null;
}

const put = (kv: KVNamespace, medicine: Medicine) => kv.put(medicineKey(medicine.id), JSON.stringify(medicine));

export type MedicineState = 'later' | 'now' | 'stopped' | 'over';

export function medicineState(m: Medicine): MedicineState {
  const today = todayIst();
  if (m.stopped_on) return 'stopped';
  if (m.end < today) return 'over';
  return m.start > today ? 'later' : 'now';
}

const isOpen = (m: Medicine) => ['later', 'now'].includes(medicineState(m));

export const dosesToday = (m: Medicine) =>
  m.doses.filter((d) => d.date === todayIst()).sort((a, b) => a.time.localeCompare(b.time));

/** A permission counts only while the person who gave it is still a guardian with access, also not paused. */
export async function permissionHolds(kv: KVNamespace, m: Medicine): Promise<boolean> {
  const [student, links, contact] = await Promise.all([
    getStudent(kv, m.student_id),
    linksForStudent(kv, m.student_id),
    getLinkedContact(kv, m.contact_id),
  ]);
  if (student?.status !== 'active' || contact?.status !== 'active') return false;
  return links.some((l) => l.linked_contact_id === m.contact_id && l.status === 'active' && !l.is_restricted);
}

/** Running ones first, then the most recent. */
export async function childMedicines(kv: KVNamespace, studentId: string): Promise<Medicine[]> {
  const rows = await indexedRows<Medicine>(kv, childKey(studentId), PREFIX);
  return rows.sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || b.start.localeCompare(a.start));
}

/** Medicines that may be given today, for the whole school. */
export async function medicinesToday(kv: KVNamespace): Promise<Medicine[]> {
  const today = todayIst();
  const rows = await datedRows<Medicine>(kv, PREFIX, today, addDays(today, MAX_START_AHEAD + MAX_DAYS));
  // A medicine stopped today stays in the list if a dose was given, so the office can see it.
  return rows.filter((m) => m.start <= today && (!m.stopped_on || (m.stopped_on === today && dosesToday(m).length > 0)));
}

export async function addMedicine(
  kv: KVNamespace,
  studentId: string,
  contactId: string,
  input: MedicineInput,
): Promise<{ ok: true; id: string } | Fail<'BAD_DATE' | 'TOO_MANY'>> {
  const today = todayIst();
  if (
    input.start < today ||
    input.start > addDays(today, MAX_START_AHEAD) ||
    input.end < input.start ||
    input.end >= addDays(input.start, MAX_DAYS)
  ) {
    return { ok: false, code: 'BAD_DATE' };
  }
  return withKeyLock(childKey(studentId), async () => {
    if ((await childMedicines(kv, studentId)).filter(isOpen).length >= MAX_OPEN) {
      return { ok: false as const, code: 'TOO_MANY' as const };
    }
    const id = newDatedId(input.end);
    await put(kv, {
      ...input,
      id,
      student_id: studentId,
      contact_id: contactId,
      created_at: new Date().toISOString(),
      stopped_on: null,
      doses: [],
    });
    await addToIndex(kv, childKey(studentId), id);
    return { ok: true as const, id };
  });
}

/** Only the guardian who gave the permission can take it back in the app. */
export async function stopMedicine(
  kv: KVNamespace,
  studentId: string,
  contactId: string,
  id: string,
): Promise<{ ok: true } | Fail<'NOT_FOUND' | 'CLOSED'>> {
  return withKeyLock(medicineKey(id), async () => {
    const medicine = await getMedicine(kv, id);
    if (medicine?.student_id !== studentId || medicine.contact_id !== contactId) {
      return { ok: false as const, code: 'NOT_FOUND' as const };
    }
    if (!isOpen(medicine)) return { ok: false as const, code: 'CLOSED' as const };
    await put(kv, { ...medicine, stopped_on: todayIst() });
    return { ok: true as const };
  });
}

/**
 * Records a dose given today. `seen` is how many doses of today the office had on screen: when
 * someone else recorded one meanwhile it is refused, so a child is not given the medicine twice.
 */
export async function recordDose(
  kv: KVNamespace,
  adminUserId: string,
  id: string,
  input: { time: string; note: string; seen: number },
): Promise<{ ok: true; student_id: string } | Fail<'NOT_FOUND' | 'CLOSED' | 'NOT_ALLOWED' | 'BAD_TIME' | 'CHANGED'>> {
  return withKeyLock(medicineKey(id), async () => {
    const medicine = await getMedicine(kv, id);
    if (!medicine) return { ok: false as const, code: 'NOT_FOUND' as const };
    if (medicineState(medicine) !== 'now') return { ok: false as const, code: 'CLOSED' as const };
    if (!(await permissionHolds(kv, medicine))) return { ok: false as const, code: 'NOT_ALLOWED' as const };
    if (dosesToday(medicine).length !== input.seen) return { ok: false as const, code: 'CHANGED' as const };
    if (`${todayIst()}T${input.time}` > nowIst()) return { ok: false as const, code: 'BAD_TIME' as const };
    const dose: Dose = {
      id: crypto.randomUUID().slice(0, 8),
      date: todayIst(),
      time: input.time,
      note: input.note,
      recorded_by: adminUserId,
    };
    await put(kv, { ...medicine, doses: [...medicine.doses, dose] });
    return { ok: true as const, student_id: medicine.student_id };
  });
}

/** Takes back a dose recorded by mistake, on the same day. */
export async function removeDose(
  kv: KVNamespace,
  id: string,
  doseId: string,
): Promise<{ ok: true; student_id: string } | Fail<'NOT_FOUND' | 'CLOSED'>> {
  return withKeyLock(medicineKey(id), async () => {
    const medicine = await getMedicine(kv, id);
    const dose = medicine?.doses.find((d) => d.id === doseId);
    if (!medicine || !dose) return { ok: false as const, code: 'NOT_FOUND' as const };
    if (dose.date !== todayIst()) return { ok: false as const, code: 'CLOSED' as const };
    await put(kv, { ...medicine, doses: medicine.doses.filter((d) => d.id !== doseId) });
    return { ok: true as const, student_id: medicine.student_id };
  });
}

export const purgeMedicines = (kv: KVNamespace, cutoff: string, budget: OpBudget) =>
  purgeDated(kv, PREFIX, childKey, cutoff, budget);

export async function eraseMedicines(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(3)) return { deleted: 0, complete: false };
  const raw = await kv.get(childKey(studentId));
  const { done, complete } = await deleteRecords(kv, raw ? (JSON.parse(raw) as string[]) : [], medicineKey, budget);
  if (complete) await kv.delete(childKey(studentId));
  else await dropFromIndex(kv, childKey(studentId), done);
  return { deleted: done.length, complete };
}
