import { findLinkedContactByUserId, selectableStudentIdsForContact } from '../roster/roster-store';

/** The child the parent has open; a parent with one child never has to choose. */
export async function activeChildOf(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null | undefined,
): Promise<string | null> {
  if (activeStudentId) return activeStudentId;
  const contact = await findLinkedContactByUserId(kv, userId);
  const selectable = contact ? await selectableStudentIdsForContact(kv, contact.id) : [];
  return selectable.length === 1 ? selectable[0]! : null;
}
