import { findUserById, hasJoined, isSeedUserId, type AuthUser } from '../auth/user-store';
import {
  getClass,
  getDivision,
  getLinkedContact,
  linksForStudent,
  listAllStudents,
  listStudentsInDivision,
  type LinkedContactRecord,
} from '../roster/roster-store';
import { joinCodeUntil } from './join-code-store';

export type JoinRow = {
  contact_id: string;
  name: string;
  children: string[];
  /** `using`: has opened the app. `code`: has an unused slip. `new`: neither. */
  state: 'using' | 'code' | 'new';
  code_until: string | null;
  /** Also works here: a paper slip must not open a teacher's or the office's account. */
  staff: boolean;
};

const onlyParent = (user: AuthUser) => user.roles.length === 1 && user.roles[0] === 'LinkedContact';

/** Guardians of a class who may see their child in the app. Null when the class does not exist. */
export async function guardiansOfClass(
  kv: KVNamespace,
  divisionId: string,
): Promise<{ class_label: string; rows: JoinRow[] } | null> {
  const division = await getDivision(kv, divisionId);
  if (!division) return null;
  const [klass, students] = await Promise.all([
    getClass(kv, division.class_id),
    listStudentsInDivision(kv, divisionId),
  ]);
  const active = students.filter((s) => !s.frozen);
  const links = await Promise.all(active.map((s) => linksForStudent(kv, s.id)));
  const children = new Map<string, string[]>();
  active.forEach((student, i) => {
    for (const link of links[i]!) {
      if (link.status !== 'active' || link.is_restricted) continue;
      children.set(link.linked_contact_id, [...(children.get(link.linked_contact_id) ?? []), student.name]);
    }
  });
  const rows = await Promise.all(
    [...children].map(async ([contactId, names]): Promise<JoinRow | null> => {
      const contact = await getLinkedContact(kv, contactId);
      if (contact?.status !== 'active') return null;
      const [user, until, joined] = await Promise.all([
        findUserById(kv, contact.user_id),
        joinCodeUntil(kv, contactId),
        hasJoined(kv, contact.user_id),
      ]);
      if (!user?.roles.includes('LinkedContact')) return null;
      return {
        contact_id: contactId,
        name: contact.display_name,
        children: names,
        state: until ? 'code' : joined ? 'using' : 'new',
        code_until: until ? new Date(until).toISOString() : null,
        staff: !onlyParent(user),
      };
    }),
  );
  return {
    class_label: `${klass?.name ?? ''} ${division.name}`.trim(),
    rows: rows
      .filter((row): row is JoinRow => row != null)
      .sort((a, b) => a.children[0]!.localeCompare(b.children[0]!) || a.name.localeCompare(b.name)),
  };
}

const digits = (text: string) => text.replace(/\D/g, '');
const plain = (text: string) => text.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');

/** The account a code may open now, or null: things can change after a slip was printed. */
export async function openAccount(kv: KVNamespace, contactId: string, dev: boolean) {
  const contact = await getLinkedContact(kv, contactId);
  if (contact?.status !== 'active') return null;
  const user = await findUserById(kv, contact.user_id);
  if (!user || !onlyParent(user) || (!dev && isSeedUserId(user.id))) return null;
  return { contact, user };
}

/**
 * Something a stranger who finds the slip does not know, and that is not printed on it:
 * the last 4 digits of the guardian's own number, or the admission number of a child of theirs.
 */
export async function answerIsRight(kv: KVNamespace, contact: LinkedContactRecord, answer: string): Promise<boolean> {
  const phone = digits(contact.phone ?? '');
  const given = answer.trim();
  if (phone.length >= 4 && /^\d{4}$/.test(given) && phone.endsWith(given)) return true;
  const typed = plain(given);
  if (!typed) return false;
  const students = (await listAllStudents(kv)).filter((s) => !s.frozen && plain(s.admission_no) === typed);
  const links = await Promise.all(students.map((s) => linksForStudent(kv, s.id)));
  return links
    .flat()
    .some((l) => l.linked_contact_id === contact.id && l.status === 'active' && !l.is_restricted);
}
