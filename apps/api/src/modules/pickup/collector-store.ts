/**
 * F53 — who may collect a child: guardians marked "pickup allowed", and the people they name, with
 * a photo and a phone number. The office can also write down who must not collect the child; only
 * the office ever sees that.
 */
import { withKeyLock } from '../../lib/key-lock';
import { claimFiles, dropFiles, takeFiles, type FileRef } from '../files/file-store';
import {
  findLinkedContactByUserId,
  getClass,
  getDivision,
  getLinkedContact,
  getStudent,
  linkedContactStudentView,
  linksForStudent,
} from '../roster/roster-store';

type Person = {
  id: string;
  name: string;
  relation: string;
  phone: string;
  photo: FileRef;
  /** The guardian who trusts this person. When that guardian may not collect, neither may they. */
  added_by: string;
  added_at: string;
};
type Blocked = { id: string; name: string; note: string; added_by: string; added_at: string };
export type Collector = { kind: 'guardian' | 'person'; id: string };

export const MAX_PEOPLE = 5;
const MAX_BLOCKED = 10;

const peopleKey = (studentId: string) => `pickup:people:${studentId}`;
const blockedKey = (studentId: string) => `pickup:blocked:${studentId}`;

type Fail<C extends string> = { ok: false; code: C };
export type Access = Fail<'NOT_LINKED' | 'FROZEN' | 'NOT_FOUND'>;

async function rows<T>(kv: KVNamespace, key: string): Promise<T[]> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T[]) : [];
}
const save = (kv: KVNamespace, key: string, list: unknown[]) =>
  list.length > 0 ? kv.put(key, JSON.stringify(list)) : kv.delete(key);
const newId = (kind: string) => `${kind}_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;

const getPeople = (kv: KVNamespace, studentId: string) => rows<Person>(kv, peopleKey(studentId));

export async function guardianMayCollect(kv: KVNamespace, studentId: string, contactId: string): Promise<boolean> {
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

/** The name of a person on the list whom a guardian may still send; null when there is none. */
export async function personOnList(kv: KVNamespace, studentId: string, id: string): Promise<string | null> {
  const person = (await getPeople(kv, studentId)).find((p) => p.id === id);
  return person && (await guardianMayCollect(kv, studentId, person.added_by)) ? person.name : null;
}

/** Small differences in how a name is typed must not hide a warning. */
const plainName = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** The person who may collect the child now, or why they may not. */
export async function findCollector(
  kv: KVNamespace,
  studentId: string,
  who: Collector,
): Promise<{ ok: true; name: string; phone: string; contactId: string } | Fail<'NOT_ALLOWED' | 'BLOCKED'>> {
  const person = who.kind === 'person' ? (await getPeople(kv, studentId)).find((p) => p.id === who.id) : null;
  const contactId = who.kind === 'person' ? person?.added_by : who.id;
  if (!contactId || !(await guardianMayCollect(kv, studentId, contactId))) return { ok: false, code: 'NOT_ALLOWED' };
  const contact = person ? null : await getLinkedContact(kv, contactId);
  const name = person?.name ?? contact?.display_name ?? '';
  const blocked = await rows<Blocked>(kv, blockedKey(studentId));
  if (blocked.some((b) => plainName(b.name) === plainName(name))) return { ok: false, code: 'BLOCKED' };
  return { ok: true, name, phone: person?.phone ?? contact?.phone ?? '', contactId };
}

// --- Parent ---

export async function parentAccess(
  kv: KVNamespace,
  userId: string,
  studentId: string,
): Promise<{ ok: true; contactId: string } | Access> {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return { ok: false, code: view.code };
  const contact = await findLinkedContactByUserId(kv, userId);
  return contact ? { ok: true, contactId: contact.id } : { ok: false, code: 'NOT_LINKED' };
}

/** Only for a guardian who may collect the child: another one does not learn who else may. */
async function collectingGuardian(
  kv: KVNamespace,
  userId: string,
  studentId: string,
): Promise<{ ok: true; contactId: string } | Access | Fail<'NOT_ALLOWED'>> {
  const access = await parentAccess(kv, userId, studentId);
  if (!access.ok) return access;
  return (await guardianMayCollect(kv, studentId, access.contactId)) ? access : { ok: false, code: 'NOT_ALLOWED' };
}

async function peopleView(kv: KVNamespace, studentId: string) {
  return Promise.all(
    (await getPeople(kv, studentId)).map(async ({ id, name, relation, phone, photo, added_by }) => ({
      id,
      name,
      relation,
      phone,
      photo,
      /** False when the guardian who added them may no longer collect the child. */
      allowed: await guardianMayCollect(kv, studentId, added_by),
    })),
  );
}

export async function childPickupPeople(kv: KVNamespace, userId: string, studentId: string) {
  const access = await collectingGuardian(kv, userId, studentId);
  if (!access.ok && access.code !== 'NOT_ALLOWED') return access;
  return {
    ok: true as const,
    allowed: access.ok,
    max: MAX_PEOPLE,
    data: access.ok ? await peopleView(kv, studentId) : [],
  };
}

export async function addPickupPerson(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  input: { name: string; relation: string; phone: string; photo: string },
): Promise<{ ok: true; id: string; contactId: string } | Access | Fail<'NOT_ALLOWED' | 'BAD_PHOTO' | 'TOO_MANY'>> {
  const access = await collectingGuardian(kv, userId, studentId);
  if (!access.ok) return access;
  return withKeyLock(peopleKey(studentId), async () => {
    const people = await getPeople(kv, studentId);
    if (people.length >= MAX_PEOPLE) return { ok: false as const, code: 'TOO_MANY' as const };
    const photo = (await takeFiles(kv, userId, [input.photo]))?.[0];
    if (!photo?.type.startsWith('image/')) return { ok: false as const, code: 'BAD_PHOTO' as const };
    const id = newId('per');
    const person = { ...input, id, photo, added_by: access.contactId, added_at: new Date().toISOString() };
    await save(kv, peopleKey(studentId), [...people, person]);
    await claimFiles(kv, [photo], { kind: 'pickup_person', id: studentId });
    return { ok: true as const, id, contactId: access.contactId };
  });
}

/** Any guardian who may collect the child can take a person off, also one another guardian added. */
export async function removeOwnPickupPerson(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  id: string,
): Promise<{ ok: true; contactId: string } | Access | Fail<'NOT_ALLOWED'>> {
  const access = await collectingGuardian(kv, userId, studentId);
  if (!access.ok) return access;
  return (await dropPeople(kv, studentId, (p) => p.id === id)) > 0 ? access : { ok: false, code: 'NOT_FOUND' };
}

/** Takes people off the list; the nightly job deletes their photos, which nobody can open any more. */
async function dropPeople(kv: KVNamespace, studentId: string, which: (person: Person) => boolean): Promise<number> {
  return withKeyLock(peopleKey(studentId), async () => {
    const people = await getPeople(kv, studentId);
    const gone = people.filter(which);
    if (gone.length === 0) return 0;
    await save(kv, peopleKey(studentId), people.filter((p) => !gone.includes(p)));
    await dropFiles(kv, gone.map((p) => p.photo));
    return gone.length;
  });
}

export const removePickupPerson = async (kv: KVNamespace, studentId: string, id: string) =>
  (await dropPeople(kv, studentId, (p) => p.id === id)) > 0;

/** The guardian was removed from the child, and the people they trusted go with them. */
export const dropPeopleOfGuardian = (kv: KVNamespace, studentId: string, contactId: string) =>
  dropPeople(kv, studentId, (p) => p.added_by === contactId);

/** The child leaves the school. Notes about who must not collect stay until the child is erased. */
export const dropAllPeople = (kv: KVNamespace, studentId: string) => dropPeople(kv, studentId, () => true);

export async function eraseCollectors(kv: KVNamespace, studentId: string): Promise<number> {
  const blocked = await rows<Blocked>(kv, blockedKey(studentId));
  await kv.delete(blockedKey(studentId));
  return blocked.length + (await dropAllPeople(kv, studentId));
}

/** Guardians to tell about a change of the list: those who can see it. */
export async function collectingGuardians(kv: KVNamespace, studentId: string): Promise<string[]> {
  const ids = [...new Set((await linksForStudent(kv, studentId)).map((l) => l.linked_contact_id))];
  const may = await Promise.all(ids.map((id) => guardianMayCollect(kv, studentId, id)));
  return ids.filter((_, i) => may[i]);
}

/** The photo of a person on the list now: for the office, and for a guardian who may collect. */
export async function mayOpenPersonPhoto(
  kv: KVNamespace,
  who: { userId: string; isAdmin: boolean; activeMode: string | null },
  studentId: string,
  fileId: string,
): Promise<boolean> {
  if (!(await getPeople(kv, studentId)).some((p) => p.photo.id === fileId)) return false;
  return who.isAdmin || (who.activeMode === 'LinkedContact' && (await collectingGuardian(kv, who.userId, studentId)).ok);
}

// --- Office ---

export async function officeCollectors(kv: KVNamespace, studentId: string) {
  const student = await getStudent(kv, studentId);
  if (!student) return null;
  const [klass, division, links, people, blocked] = await Promise.all([
    getClass(kv, student.class_id),
    getDivision(kv, student.division_id),
    linksForStudent(kv, studentId),
    peopleView(kv, studentId),
    rows<Blocked>(kv, blockedKey(studentId)),
  ]);
  const names = new Set(blocked.map((b) => plainName(b.name)));
  const guardians = await Promise.all(
    links
      .filter((l) => l.status !== 'revoked')
      .map(async (l) => {
        const contact = await getLinkedContact(kv, l.linked_contact_id);
        const name = contact?.display_name ?? '';
        return {
          id: l.linked_contact_id,
          name,
          phone: contact?.phone ?? '',
          allowed: await guardianMayCollect(kv, studentId, l.linked_contact_id),
          blocked: names.has(plainName(name)),
        };
      }),
  );
  return {
    student_name: student.name,
    admission_no: student.admission_no,
    class_label: `${klass?.name ?? ''} ${division?.name ?? ''}`.trim(),
    guardians,
    people: people.map((p) => ({ ...p, blocked: names.has(plainName(p.name)) })),
    blocked: blocked.map(({ id, name, note }) => ({ id, name, note })),
  };
}

export async function addBlocked(
  kv: KVNamespace,
  adminUserId: string,
  studentId: string,
  input: { name: string; note: string },
): Promise<{ ok: true; id: string } | Fail<'NOT_FOUND' | 'TOO_MANY'>> {
  if (!(await getStudent(kv, studentId))) return { ok: false, code: 'NOT_FOUND' };
  return withKeyLock(blockedKey(studentId), async () => {
    const list = await rows<Blocked>(kv, blockedKey(studentId));
    if (list.length >= MAX_BLOCKED) return { ok: false as const, code: 'TOO_MANY' as const };
    const id = newId('blk');
    await save(kv, blockedKey(studentId), [
      ...list,
      { id, ...input, added_by: adminUserId, added_at: new Date().toISOString() },
    ]);
    return { ok: true as const, id };
  });
}

export async function removeBlocked(kv: KVNamespace, studentId: string, id: string): Promise<boolean> {
  return withKeyLock(blockedKey(studentId), async () => {
    const list = await rows<Blocked>(kv, blockedKey(studentId));
    if (!list.some((b) => b.id === id)) return false;
    await save(kv, blockedKey(studentId), list.filter((b) => b.id !== id));
    return true;
  });
}
