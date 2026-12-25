/** F45 — who has confirmed an urgent message, and whom the office has to phone. */
import { guardiansWithAccess } from '../announcements/announce-readers';
import { getStudent, linksForStudent, getLinkedContact, listClassesWithDivisions, listTeachers } from '../roster/roster-store';
import { isMeant, sendProgress } from './emergency-send';
import { seenBy, type EmergencyMessage } from './emergency-store';

export type EmergencyRow = {
  id: string;
  kind: 'family' | 'teacher';
  name: string;
  class_label: string | null;
  guardian: string | null;
  phone: string | null;
  /** No guardian can open the app, so only a phone call reaches them. */
  no_app: boolean;
  seen_at: string | null;
  seen_by: string | null;
};

/** Children read in one call, to stay below the KV limit. */
const PAGE = 60;

/** The teachers come with the first part. */
export async function emergencyReport(kv: KVNamespace, message: EmergencyMessage, offset: number) {
  const [job, seen, classes] = await Promise.all([
    sendProgress(kv, message.id),
    seenBy(kv, message),
    listClassesWithDivisions(kv),
  ]);
  const ids = job?.student_ids ?? [];
  const labels = new Map(classes.flatMap((c) => c.divisions.map((d) => [d.id, `${c.name} ${d.name}`] as const)));
  const families = await Promise.all(
    ids.slice(offset, offset + PAGE).map(async (id): Promise<EmergencyRow[]> => {
      const student = await getStudent(kv, id);
      if (!student || !isMeant(message.audience, student)) return [];
      const guardians = await guardiansWithAccess(kv, student);
      const first = guardians
        .flatMap((g) => (seen.has(g.user_id) ? [{ name: g.display_name, at: seen.get(g.user_id)! }] : []))
        .sort((a, b) => a.at.localeCompare(b.at))[0];
      const call = guardians[0] ?? (await mainGuardian(kv, id));
      return [
        {
          id,
          kind: 'family',
          name: student.name,
          class_label: labels.get(student.division_id) ?? null,
          guardian: call?.display_name ?? null,
          phone: call?.phone ?? null,
          no_app: guardians.length === 0,
          seen_at: first?.at ?? null,
          seen_by: first?.name ?? null,
        },
      ];
    }),
  );
  const teachers = offset === 0 ? (await listTeachers(kv)).filter((t) => t.status === 'active') : [];
  const rows = [
    ...teachers.map(
      (t): EmergencyRow => ({
        id: t.id,
        kind: 'teacher',
        name: t.display_name,
        class_label: null,
        guardian: null,
        phone: null,
        no_app: false,
        seen_at: seen.get(t.user_id) ?? null,
        seen_by: null,
      }),
    ),
    ...families.flat(),
  ];
  return { rows, next_offset: offset + PAGE < ids.length ? offset + PAGE : null };
}

/** For a family without the app: who is on record, unless a court or the school keeps them away. */
async function mainGuardian(kv: KVNamespace, studentId: string) {
  const links = (await linksForStudent(kv, studentId)).filter((l) => l.status !== 'revoked' && !l.is_restricted);
  const main = links.find((l) => l.is_primary_guardian) ?? links[0];
  return main ? getLinkedContact(kv, main.linked_contact_id) : null;
}
