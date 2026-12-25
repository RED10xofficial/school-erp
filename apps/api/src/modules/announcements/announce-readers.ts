import { getLinkedContact, linksForStudent, listClassesWithDivisions, type LinkedContactRecord, type StudentRecord } from '../roster/roster-store';
import { getAdminAnnouncement, recipientsOf } from './admin-announce-store';
import { schoolNow } from '../fees/fees-store';
import { isTracked, listReceipts, type Receipt } from './receipt-store';

type ReaderRow = {
  /** The child for families, the teacher for staff. */
  id: string;
  name: string;
  class_label: string | null;
  /** The guardian to contact. */
  guardian: string | null;
  /** Nobody can open it in the app: access is paused or restricted for every guardian. */
  unreachable: boolean;
  read_at: string | null;
  read_by: string | null;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
};

const earliest = (receipts: { name: string; receipt: Receipt }[], field: 'read_at' | 'acknowledged_at') =>
  receipts
    .flatMap(({ name, receipt }) => (receipt[field] ? [{ name, at: receipt[field] }] : []))
    .sort((a, b) => a.at.localeCompare(b.at))[0];

/** The guardians on record who can open the app for this child now, the main one first. */
export async function guardiansWithAccess(kv: KVNamespace, student: StudentRecord): Promise<LinkedContactRecord[]> {
  const links = (await linksForStudent(kv, student.id)).filter(
    (link) => !student.frozen && link.status !== 'revoked' && link.status !== 'frozen' && !link.is_restricted,
  );
  links.sort((a, b) => Number(b.is_primary_guardian) - Number(a.is_primary_guardian));
  const contacts = await Promise.all(links.map((link) => getLinkedContact(kv, link.linked_contact_id)));
  return contacts.filter((c): c is LinkedContactRecord => c?.status === 'active');
}

/** One guardian opening or confirming it is enough for the child's family. */
async function familyRow(
  kv: KVNamespace,
  student: StudentRecord,
  classLabel: string,
  receipts: Map<string, Receipt>,
): Promise<ReaderRow> {
  const canRead = await guardiansWithAccess(kv, student);
  const seen = canRead.flatMap((contact) => {
    const receipt = receipts.get(contact.user_id);
    return receipt ? [{ name: contact.display_name, receipt }] : [];
  });
  const read = earliest(seen, 'read_at');
  const confirmed = earliest(seen, 'acknowledged_at');
  return {
    id: student.id,
    name: student.name,
    class_label: classLabel,
    guardian: canRead[0]?.display_name ?? null,
    unreachable: canRead.length === 0,
    read_at: read?.at ?? null,
    read_by: read?.name ?? null,
    acknowledged_at: confirmed?.at ?? null,
    acknowledged_by: confirmed?.name ?? null,
  };
}

/** F38 — which families or teachers opened an office announcement. Null when it is not a sent one. */
export async function announcementReaders(kv: KVNamespace, id: string) {
  const row = await getAdminAnnouncement(kv, id);
  if (!row || row.published_at > schoolNow().toISOString()) return null;
  const teacherNotice = row.audience === 'all_teachers' || row.audience === 'teacher';
  const report = { kind: teacherNotice ? ('teachers' as const) : ('families' as const), needs_ack: row.needs_ack ?? false };
  if (!isTracked(row.published_at)) return { ...report, tracked: false, rows: [] };

  const [recipients, receipts] = await Promise.all([recipientsOf(kv, row), listReceipts(kv, id)]);
  let rows: ReaderRow[];
  if ('teachers' in recipients) {
    rows = recipients.teachers.map((teacher) => {
      const receipt = receipts.get(teacher.user_id);
      return {
        id: teacher.id,
        name: teacher.display_name,
        class_label: null,
        guardian: null,
        unreachable: false,
        read_at: receipt?.read_at ?? null,
        read_by: null,
        acknowledged_at: receipt?.acknowledged_at ?? null,
        acknowledged_by: null,
      };
    });
  } else {
    const labels = new Map(
      (await listClassesWithDivisions(kv)).flatMap((klass) =>
        klass.divisions.map((division) => [division.id, `${klass.name} ${division.name}`] as const),
      ),
    );
    rows = await Promise.all(
      recipients.students.map((student) => familyRow(kv, student, labels.get(student.division_id) ?? '', receipts)),
    );
  }
  rows.sort(
    (a, b) =>
      (a.class_label ?? '').localeCompare(b.class_label ?? '', 'en', { numeric: true }) || a.name.localeCompare(b.name),
  );
  return { ...report, tracked: true, rows };
}
