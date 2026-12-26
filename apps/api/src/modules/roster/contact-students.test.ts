import { describe, expect, it } from 'vitest';
import {
  createStudent,
  createStudentLink,
  selectableStudentIdsForContact,
} from './roster-store';

function memoryKv() {
  const store = new Map<string, string>();
  const reads: string[] = [];
  const kv = {
    async get(key: string) {
      reads.push(key);
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
  return { store, reads, kv: kv as unknown as KVNamespace };
}

const child = (name: string, contact: { linked_contact_id: string } | string) => ({
  name,
  admission_no: name,
  class_id: 'c1',
  division_id: 'd1',
  primary_guardian:
    typeof contact === 'string'
      ? { create_linked_contact: { email: contact, display_name: contact, password: 'CorrectHorseBattery1!' } }
      : contact,
});

describe('children of a contact', () => {
  it('follows new links without reading other families', async () => {
    const { reads, kv } = memoryKv();
    const first = await createStudent(kv, child('one', 'a@x.test'));
    const other = await createStudent(kv, child('two', 'b@x.test'));
    const lc = first.primary.id;
    const sibling = await createStudent(kv, child('three', { linked_contact_id: lc }));
    reads.length = 0;

    expect(await selectableStudentIdsForContact(kv, lc)).toEqual([first.student.id, sibling.student.id]);
    expect(reads.filter((k) => k.includes(other.student.id))).toEqual([]);

    await createStudentLink(kv, { student_id: other.student.id, linked_contact_id: lc });
    expect(await selectableStudentIdsForContact(kv, lc)).toEqual([
      first.student.id,
      other.student.id,
      sibling.student.id,
    ]);
  });

  it('builds the index for a contact from before it existed', async () => {
    const { store, kv } = memoryKv();
    const first = await createStudent(kv, child('one', 'a@x.test'));
    const key = `roster:contact_students:${first.primary.id}`;
    store.delete(key);
    const sibling = await createStudent(kv, child('two', { linked_contact_id: first.primary.id }));
    expect(store.has(key)).toBe(false);

    expect(await selectableStudentIdsForContact(kv, first.primary.id)).toEqual([first.student.id, sibling.student.id]);
    expect(JSON.parse(store.get(key)!)).toEqual([first.student.id, sibling.student.id]);
  });
});
