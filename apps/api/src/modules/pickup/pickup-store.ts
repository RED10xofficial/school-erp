/**
 * F36 — early pickup. A guardian marked "pickup allowed" asks to collect the child before school
 * ends, the office answers, and records when the child has left. The permission is checked again at
 * every step, because the office can remove it in between.
 *
 * Keys start with the date, so one day or month is read with a prefix.
 */
import { addDays, addToIndex, datedRows, indexedRows, newDatedId, purgeDated } from '../../lib/dated-keys';
import { withKeyLock } from '../../lib/key-lock';
import { resolveTeacherContext } from '../attendance/attendance-store';
import { nowIst, todayIst } from '../fees/fees-store';
import { deleteRecords, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import {
  getClass,
  getDivision,
  getLinkedContact,
  getStudent,
} from '../roster/roster-store';

import {
  eraseCollectors,
  findCollector,
  guardianMayCollect,
  parentAccess,
  personOnList,
  type Access,
  type Collector,
} from './collector-store';

export type PickupStatus = 'pending' | 'approved' | 'declined' | 'cancelled' | 'collected';

type Pickup = {
  id: string;
  student_id: string;
  /** The guardian who asked, or who trusts the person who came. */
  contact_id: string;
  /** F53 — somebody from the child's list comes instead of the guardian; the name as it was then. */
  person_id?: string | null;
  person_name?: string;
  date: string;
  time: string;
  reason: string;
  status: PickupStatus;
  requested_at: string;
  decided_at: string | null;
  decided_by: string | null;
  /** What the office wrote to the guardian. */
  note: string;
  /** HH:MM in India. */
  collected_at: string | null;
  /** F53 — who was at the office. Older records have only the guardian. */
  collected_by?: string;
  /** F53 — collected without a request. */
  walk_in?: true;
};

export const MAX_DAYS_AHEAD = 30;
const HISTORY_DAYS = 30;

const PREFIX = 'pickup:req:';
const pickupKey = (id: string) => `${PREFIX}${id}`;
const childKey = (studentId: string) => `pickup:student:${studentId}`;

type Fail<C extends string> = { ok: false; code: C };

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

const put = (kv: KVNamespace, pickup: Pickup) => kv.put(pickupKey(pickup.id), JSON.stringify(pickup));

/** The day has passed, or nobody can act on the request any more. */
const isOver = (p: Pickup) => p.date < todayIst();
const isOpen = (p: Pickup) => p.status === 'pending' || p.status === 'approved';

/** Whether the person the guardian named, or the guardian, may still collect the child. */
async function requestedCollector(kv: KVNamespace, p: Pickup) {
  const who: Collector = p.person_id ? { kind: 'person', id: p.person_id } : { kind: 'guardian', id: p.contact_id };
  const [found, asked] = await Promise.all([
    findCollector(kv, p.student_id, who),
    guardianMayCollect(kv, p.student_id, p.contact_id),
  ]);
  return found.ok && asked ? found : null;
}

async function childPickupRows(kv: KVNamespace, studentId: string): Promise<Pickup[]> {
  const rows = await indexedRows<Pickup>(kv, childKey(studentId), PREFIX);
  return rows.sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
}

const datedPickups = (kv: KVNamespace, from: string, to: string) => datedRows<Pickup>(kv, PREFIX, from, to);

// --- Parent ---

/**
 * Every guardian sees that the child leaves early. Another guardian's request does not name them
 * or show what they and the office wrote. Who collected the child is shown to guardians who may
 * collect it themselves (F53).
 */
export async function childPickups(kv: KVNamespace, userId: string, studentId: string) {
  const access = await parentAccess(kv, userId, studentId);
  if (!access.ok) return access;
  const [allowed, rows] = await Promise.all([
    guardianMayCollect(kv, studentId, access.contactId),
    childPickupRows(kv, studentId),
  ]);
  return {
    ok: true as const,
    allowed,
    today: todayIst(),
    last_date: addDays(todayIst(), MAX_DAYS_AHEAD),
    data: rows.slice(0, 30).map((p) => {
      const mine = p.contact_id === access.contactId;
      return {
        id: p.id,
        date: p.date,
        time: p.time,
        status: p.status,
        over: isOver(p),
        collected_at: p.collected_at,
        collected_by: allowed ? (p.collected_by ?? '') : '',
        walk_in: p.walk_in ?? false,
        person_name: mine ? (p.person_name ?? '') : '',
        mine,
        reason: mine ? p.reason : '',
        note: mine ? p.note : '',
        can_cancel: mine && isOpen(p) && !isOver(p),
      };
    }),
  };
}

export async function requestPickup(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  input: { date: string; time: string; reason: string; person_id: string | null },
): Promise<{ ok: true; id: string } | Access | Fail<'NOT_ALLOWED' | 'PERSON_GONE' | 'BAD_DATE' | 'EXISTS'>> {
  const access = await parentAccess(kv, userId, studentId);
  if (!access.ok) return access;
  if (!(await guardianMayCollect(kv, studentId, access.contactId))) return { ok: false, code: 'NOT_ALLOWED' };
  let person_name = '';
  if (input.person_id) {
    // Not whether the office wrote a note about this person: only the office sees that warning.
    const name = await personOnList(kv, studentId, input.person_id);
    if (!name) return { ok: false, code: 'PERSON_GONE' };
    person_name = name;
  }
  if (`${input.date}T${input.time}` <= nowIst() || input.date > addDays(todayIst(), MAX_DAYS_AHEAD)) {
    return { ok: false, code: 'BAD_DATE' };
  }
  return withKeyLock(childKey(studentId), async () => {
    const rows = await childPickupRows(kv, studentId);
    if (rows.some((p) => p.date === input.date && isOpen(p))) return { ok: false as const, code: 'EXISTS' as const };
    const id = newDatedId(input.date);
    await put(kv, {
      id,
      student_id: studentId,
      contact_id: access.contactId,
      ...input,
      person_name,
      status: 'pending',
      requested_at: new Date().toISOString(),
      decided_at: null,
      decided_by: null,
      note: '',
      collected_at: null,
    });
    await addToIndex(kv, childKey(studentId), id);
    return { ok: true as const, id };
  });
}

/** Also after approval, until the child has been collected. */
export async function cancelPickup(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  id: string,
): Promise<{ ok: true } | Access | Fail<'CLOSED'>> {
  const access = await parentAccess(kv, userId, studentId);
  if (!access.ok) return access;
  return withKeyLock(pickupKey(id), async () => {
    const pickup = await getJson<Pickup>(kv, pickupKey(id));
    if (!pickup || pickup.student_id !== studentId || pickup.contact_id !== access.contactId) {
      return { ok: false as const, code: 'NOT_FOUND' as const };
    }
    if (!isOpen(pickup) || isOver(pickup)) return { ok: false as const, code: 'CLOSED' as const };
    await put(kv, { ...pickup, status: 'cancelled' });
    return { ok: true as const };
  });
}

// --- Office ---

/** `upcoming`: today and later, soonest first. `past`: the last 30 days, newest first. */
export async function adminPickups(kv: KVNamespace, view: 'upcoming' | 'past') {
  const today = todayIst();
  const rows =
    view === 'upcoming'
      ? await datedPickups(kv, today, addDays(today, MAX_DAYS_AHEAD))
      : await datedPickups(kv, addDays(today, -HISTORY_DAYS), addDays(today, -1));
  rows.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`) * (view === 'past' ? -1 : 1));
  return Promise.all(
    rows.map(async (p) => {
      const [student, contact, collector] = await Promise.all([
        getStudent(kv, p.student_id),
        getLinkedContact(kv, p.contact_id),
        requestedCollector(kv, p),
      ]);
      const [klass, division] = student
        ? await Promise.all([getClass(kv, student.class_id), getDivision(kv, student.division_id)])
        : [null, null];
      return {
        id: p.id,
        date: p.date,
        time: p.time,
        reason: p.reason,
        status: p.status,
        note: p.note,
        collected_at: p.collected_at,
        over: isOver(p),
        today: p.date === today,
        student_id: p.student_id,
        student_name: student?.name ?? '',
        admission_no: student?.admission_no ?? '',
        class_label: `${klass?.name ?? ''} ${division?.name ?? ''}`.trim(),
        guardian_name: contact?.display_name ?? '',
        guardian_phone: contact?.phone ?? '',
        person_name: p.person_name ?? '',
        collected_by: p.collected_by ?? '',
        walk_in: p.walk_in ?? false,
        /** False when the permission was taken away, or the office wrote a note about the person. */
        allowed: !!collector,
      };
    }),
  );
}

export type PickupAction = 'approve' | 'decline';

/** Declining also works on an approved request, in case the office must take it back. */
export async function decidePickup(
  kv: KVNamespace,
  adminUserId: string,
  id: string,
  action: PickupAction,
  note: string,
): Promise<
  | { ok: true; student_id: string; contact_id: string }
  | Fail<'NOT_FOUND' | 'CLOSED' | 'NOT_ALLOWED'>
> {
  return withKeyLock(pickupKey(id), async () => {
    const pickup = await getJson<Pickup>(kv, pickupKey(id));
    if (!pickup) return { ok: false as const, code: 'NOT_FOUND' as const };
    const expected = action === 'approve' ? pickup.status === 'pending' : isOpen(pickup);
    if (!expected || isOver(pickup)) return { ok: false as const, code: 'CLOSED' as const };
    if (action === 'approve' && !(await requestedCollector(kv, pickup))) {
      return { ok: false as const, code: 'NOT_ALLOWED' as const };
    }
    await put(kv, {
      ...pickup,
      status: action === 'approve' ? 'approved' : 'declined',
      decided_at: new Date().toISOString(),
      decided_by: adminUserId,
      note,
    });
    return { ok: true as const, student_id: pickup.student_id, contact_id: pickup.contact_id };
  });
}

/**
 * F53 — the child leaves the office with this person now. An early pickup asked for today is closed
 * with it, also when somebody else on the list came; without one, a new record is made.
 */
export async function collectChild(
  kv: KVNamespace,
  adminUserId: string,
  studentId: string,
  who: Collector,
): Promise<{ ok: true; id: string } | Fail<'NOT_ALLOWED' | 'BLOCKED' | 'ALREADY'>> {
  return withKeyLock(childKey(studentId), async () => {
    const collector = await findCollector(kv, studentId, who);
    if (!collector.ok) return collector;
    const today = todayIst();
    const rows = (await childPickupRows(kv, studentId)).filter((p) => p.date === today);
    if (rows.some((p) => p.status === 'collected')) return { ok: false as const, code: 'ALREADY' as const };
    const collected = {
      status: 'collected' as const,
      collected_at: nowIst().slice(11),
      collected_by: collector.name,
      decided_by: adminUserId,
    };
    const open = rows.find(isOpen);
    if (open) {
      // Read again under its own lock: the guardian may cancel at this moment.
      const closed = await withKeyLock(pickupKey(open.id), async () => {
        const now = await getJson<Pickup>(kv, pickupKey(open.id));
        if (!now || !isOpen(now)) return false;
        await put(kv, { ...now, ...collected });
        return true;
      });
      if (closed) return { ok: true as const, id: open.id };
    }
    const id = newDatedId(today);
    await put(kv, {
      id,
      student_id: studentId,
      contact_id: collector.contactId,
      person_id: who.kind === 'person' ? who.id : null,
      person_name: who.kind === 'person' ? collector.name : '',
      date: today,
      time: collected.collected_at,
      reason: '',
      requested_at: new Date().toISOString(),
      decided_at: null,
      note: '',
      walk_in: true,
      ...collected,
    });
    await addToIndex(kv, childKey(studentId), id);
    return { ok: true as const, id };
  });
}

/** What the office needs to hand a child over: today's request and whether the child has left. */
export async function childToday(kv: KVNamespace, studentId: string) {
  const rows = (await childPickupRows(kv, studentId)).filter((p) => p.date === todayIst());
  const done = rows.find((p) => p.status === 'collected');
  const open = rows.find(isOpen);
  return {
    collected: done ? { at: done.collected_at, by: done.collected_by ?? '' } : null,
    request: open
      ? { time: open.time, status: open.status, collector_id: open.person_id ?? open.contact_id }
      : null,
  };
}

/** F51 — children somebody has already taken home today, so the bus does not wait for them. */
export async function collectedToday(kv: KVNamespace): Promise<Set<string>> {
  const today = todayIst();
  const rows = await datedPickups(kv, today, today);
  return new Set(rows.filter((p) => p.status === 'collected').map((p) => p.student_id));
}

// --- Class teacher ---

/** Children of the class who leave early today. Null when the user is not a class teacher. */
export async function classPickupsToday(kv: KVNamespace, userId: string) {
  const ctx = await resolveTeacherContext(kv, userId);
  if (!ctx.ok) return null;
  const today = todayIst();
  const rows = (await datedPickups(kv, today, today)).filter((p) => p.status === 'approved' || p.status === 'collected');
  const found = await Promise.all(
    rows.map(async (p) => {
      const student = await getStudent(kv, p.student_id);
      if (student?.division_id !== ctx.classTeacher.division_id) return [];
      // A permission taken away after approval must not send the child out.
      if (p.status === 'approved' && !(await requestedCollector(kv, p))) return [];
      return [
        {
          id: p.id,
          time: p.time,
          student_id: p.student_id,
          student_name: student.name,
          guardian_name:
            p.collected_by || p.person_name || ((await getLinkedContact(kv, p.contact_id))?.display_name ?? ''),
          collected_at: p.collected_at,
        },
      ];
    }),
  );
  return found.flat().sort((a, b) => a.time.localeCompare(b.time));
}

// --- Retention (F29) and erasure (F31) ---

/** Deletes requests for days before the cutoff. */
export const purgePickups = (kv: KVNamespace, cutoff: string, budget: OpBudget) =>
  purgeDated(kv, PREFIX, childKey, cutoff, budget);

export async function eraseStudentPickups(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(8)) return { deleted: 0, complete: false };
  const people = await eraseCollectors(kv, studentId);
  const ids = (await getJson<string[]>(kv, childKey(studentId))) ?? [];
  const { done, complete } = await deleteRecords(kv, ids, pickupKey, budget);
  if (complete) await kv.delete(childKey(studentId));
  else await dropFromIndex(kv, childKey(studentId), done);
  return { deleted: done.length + people, complete };
}
