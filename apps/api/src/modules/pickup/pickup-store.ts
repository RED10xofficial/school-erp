/**
 * F36 — early pickup. A guardian marked "pickup allowed" asks to collect the child before school
 * ends, the office answers, and records when the child has left. The permission is checked again at
 * every step, because the office can remove it in between.
 *
 * Keys start with the date, so one day or month is read with a prefix.
 */
import { withKeyLock } from '../../lib/key-lock';
import { resolveTeacherContext } from '../attendance/attendance-store';
import { nowIst, todayIst } from '../fees/fees-store';
import { deleteRecords, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import {
  findLinkedContactByUserId,
  getClass,
  getDivision,
  getLinkedContact,
  getStudent,
  linkedContactStudentView,
  linksForStudent,
} from '../roster/roster-store';

export type PickupStatus = 'pending' | 'approved' | 'declined' | 'cancelled' | 'collected';

type Pickup = {
  id: string;
  student_id: string;
  /** The guardian who asks is the one who collects. */
  contact_id: string;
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
};

export const MAX_DAYS_AHEAD = 30;
const HISTORY_DAYS = 30;

const PREFIX = 'pickup:req:';
const pickupKey = (id: string) => `${PREFIX}${id}`;
const childKey = (studentId: string) => `pickup:student:${studentId}`;

type Fail<C extends string> = { ok: false; code: C };
type Access = Fail<'NOT_LINKED' | 'FROZEN' | 'NOT_FOUND'>;

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

const put = (kv: KVNamespace, pickup: Pickup) => kv.put(pickupKey(pickup.id), JSON.stringify(pickup));

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** The day has passed, or nobody can act on the request any more. */
const isOver = (p: Pickup) => p.date < todayIst();
const isOpen = (p: Pickup) => p.status === 'pending' || p.status === 'approved';

async function mayCollect(kv: KVNamespace, studentId: string, contactId: string): Promise<boolean> {
  const [student, links, contact] = await Promise.all([
    getStudent(kv, studentId),
    linksForStudent(kv, studentId),
    getLinkedContact(kv, contactId),
  ]);
  if (student?.status !== 'active' || contact?.status !== 'active') return false;
  return links.some(
    (l) => l.linked_contact_id === contactId && l.status !== 'revoked' && !l.is_restricted && l.can_pickup === true,
  );
}

async function childPickupRows(kv: KVNamespace, studentId: string): Promise<Pickup[]> {
  const ids = (await getJson<string[]>(kv, childKey(studentId))) ?? [];
  const rows = await Promise.all(ids.map((id) => getJson<Pickup>(kv, pickupKey(id))));
  return rows.filter((p): p is Pickup => p !== null).sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
}

async function datedPickups(kv: KVNamespace, from: string, to: string): Promise<Pickup[]> {
  const ids: string[] = [];
  for (const month of new Set([from.slice(0, 7), addDays(from, 15).slice(0, 7), to.slice(0, 7)])) {
    let cursor: string | undefined;
    do {
      const page: KVNamespaceListResult<unknown> = await kv.list({ prefix: `${PREFIX}${month}`, cursor });
      for (const { name } of page.keys) {
        const id = name.slice(PREFIX.length);
        if (id.slice(0, 10) >= from && id.slice(0, 10) <= to) ids.push(id);
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  }
  const rows = await Promise.all(ids.map((id) => getJson<Pickup>(kv, pickupKey(id))));
  return rows.filter((p): p is Pickup => p !== null);
}

// --- Parent ---

async function parentAccess(
  kv: KVNamespace,
  userId: string,
  studentId: string,
): Promise<{ ok: true; contactId: string } | Access> {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return { ok: false, code: view.code };
  const contact = await findLinkedContactByUserId(kv, userId);
  return contact ? { ok: true, contactId: contact.id } : { ok: false, code: 'NOT_LINKED' };
}

/**
 * Every guardian sees that the child leaves early. Another guardian's request does not name them
 * or show what they and the office wrote.
 */
export async function childPickups(kv: KVNamespace, userId: string, studentId: string) {
  const access = await parentAccess(kv, userId, studentId);
  if (!access.ok) return access;
  const [allowed, rows] = await Promise.all([
    mayCollect(kv, studentId, access.contactId),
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
  input: { date: string; time: string; reason: string },
): Promise<{ ok: true; id: string } | Access | Fail<'NOT_ALLOWED' | 'BAD_DATE' | 'EXISTS'>> {
  const access = await parentAccess(kv, userId, studentId);
  if (!access.ok) return access;
  if (!(await mayCollect(kv, studentId, access.contactId))) return { ok: false, code: 'NOT_ALLOWED' };
  if (`${input.date}T${input.time}` <= nowIst() || input.date > addDays(todayIst(), MAX_DAYS_AHEAD)) {
    return { ok: false, code: 'BAD_DATE' };
  }
  return withKeyLock(childKey(studentId), async () => {
    const rows = await childPickupRows(kv, studentId);
    if (rows.some((p) => p.date === input.date && isOpen(p))) return { ok: false as const, code: 'EXISTS' as const };
    const id = `${input.date}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    await put(kv, {
      id,
      student_id: studentId,
      contact_id: access.contactId,
      ...input,
      status: 'pending',
      requested_at: new Date().toISOString(),
      decided_at: null,
      decided_by: null,
      note: '',
      collected_at: null,
    });
    const ids = (await getJson<string[]>(kv, childKey(studentId))) ?? [];
    await kv.put(childKey(studentId), JSON.stringify([id, ...ids]));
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
      const [student, contact, allowed] = await Promise.all([
        getStudent(kv, p.student_id),
        getLinkedContact(kv, p.contact_id),
        mayCollect(kv, p.student_id, p.contact_id),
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
        /** False when the office has since taken the permission away. */
        allowed,
      };
    }),
  );
}

export type PickupAction = 'approve' | 'decline' | 'collected';

/** Declining also works on an approved request, in case the office must take it back. */
export async function decidePickup(
  kv: KVNamespace,
  adminUserId: string,
  id: string,
  action: PickupAction,
  note: string,
): Promise<
  | { ok: true; student_id: string; contact_id: string }
  | Fail<'NOT_FOUND' | 'CLOSED' | 'NOT_ALLOWED' | 'NOT_TODAY'>
> {
  return withKeyLock(pickupKey(id), async () => {
    const pickup = await getJson<Pickup>(kv, pickupKey(id));
    if (!pickup) return { ok: false as const, code: 'NOT_FOUND' as const };
    const expected = action === 'approve' ? pickup.status === 'pending' : action === 'collected' ? pickup.status === 'approved' : isOpen(pickup);
    if (!expected || isOver(pickup)) return { ok: false as const, code: 'CLOSED' as const };
    if (action === 'collected' && pickup.date !== todayIst()) return { ok: false as const, code: 'NOT_TODAY' as const };
    if (action !== 'decline' && !(await mayCollect(kv, pickup.student_id, pickup.contact_id))) {
      return { ok: false as const, code: 'NOT_ALLOWED' as const };
    }
    const next: Pickup =
      action === 'collected'
        ? { ...pickup, status: 'collected', collected_at: nowIst().slice(11) }
        : {
            ...pickup,
            status: action === 'approve' ? 'approved' : 'declined',
            decided_at: new Date().toISOString(),
            decided_by: adminUserId,
            note,
          };
    await put(kv, next);
    return { ok: true as const, student_id: pickup.student_id, contact_id: pickup.contact_id };
  });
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
      if (p.status === 'approved' && !(await mayCollect(kv, p.student_id, p.contact_id))) return [];
      return [
        {
          id: p.id,
          time: p.time,
          student_id: p.student_id,
          student_name: student.name,
          guardian_name: (await getLinkedContact(kv, p.contact_id))?.display_name ?? '',
          collected_at: p.collected_at,
        },
      ];
    }),
  );
  return found.flat().sort((a, b) => a.time.localeCompare(b.time));
}

// --- Retention (F29) and erasure (F31) ---

/** Deletes requests for days before the cutoff. */
export async function purgePickups(kv: KVNamespace, cutoff: string, budget: OpBudget): Promise<ErasedPart> {
  const before = cutoff.slice(0, 10);
  let deleted = 0;
  let cursor: string | undefined;
  do {
    if (!budget.take(1)) return { deleted, complete: false };
    // Oldest first, because the keys start with the date.
    const page: KVNamespaceListResult<unknown> = await kv.list({ prefix: PREFIX, cursor });
    for (const { name } of page.keys) {
      const id = name.slice(PREFIX.length);
      if (id.slice(0, 10) >= before) return { deleted, complete: true };
      if (!budget.take(4)) return { deleted, complete: false };
      const pickup = await getJson<Pickup>(kv, name);
      if (pickup) await dropFromIndex(kv, childKey(pickup.student_id), [id]);
      await kv.delete(name);
      deleted += 1;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return { deleted, complete: true };
}

export async function eraseStudentPickups(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(3)) return { deleted: 0, complete: false };
  const ids = (await getJson<string[]>(kv, childKey(studentId))) ?? [];
  const { done, complete } = await deleteRecords(kv, ids, pickupKey, budget);
  if (complete) await kv.delete(childKey(studentId));
  else await dropFromIndex(kv, childKey(studentId), done);
  return { deleted: done.length, complete };
}
