/**
 * F16 — the school's AI switch and the primary guardian's AI consent (KV).
 * Consent is separate from processing consent, per student, and tied to the guardian link that
 * gave it: when the primary guardian changes, the new one must be asked again.
 */
import {
  findLinkedContactByUserId,
  getClass,
  getDivision,
  getLinkedContact,
  linksForStudent,
  listStudents,
  type StudentLinkRecord,
} from '../roster/roster-store';
import { connectionHost, getConnection } from './connection';

/** Bump when the notice wording changes in meaning; earlier acceptances then stop counting. */
export const AI_NOTICE_VERSION = '2';

/** F61: the notice names who receives the data, so another recipient is another notice. */
export async function aiNoticeVersion(kv: KVNamespace): Promise<string> {
  const connection = await getConnection(kv);
  return connection ? `${AI_NOTICE_VERSION}:${connectionHost(connection)}` : AI_NOTICE_VERSION;
}

export type AiFlag = { enabled: boolean; updated_at: string | null };

/** Kept as history (newest last): it is the proof of consent, so entries are never removed. */
export type AiConsentRecord = {
  link_id: string;
  linked_contact_id: string;
  notice_version: string;
  accepted_at: string;
  revoked_at: string | null;
  /** Missing on records ended before F28. */
  ended_by?: ConsentEndedBy;
};

export type ConsentEndedBy = 'guardian' | 'school';

export type AiConsentStatus = 'accepted' | 'withdrawn' | 'none';

/** F16 for parents, F24 for the office. Separate, so one never turns on the other. */
export type AiFlagName = 'ff_ai_progress' | 'ff_admin_copilot';
const consentKey = (studentId: string) => `ai:consent:${studentId}`;

/** Typed reads skip the per-request cache, so a withdrawal counts at once. */
async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key, { type: 'text' });
  return raw ? (JSON.parse(raw) as T) : null;
}

/** Off until an Admin turns it on. */
export async function getAiFlag(kv: KVNamespace, name: AiFlagName = 'ff_ai_progress'): Promise<AiFlag> {
  return (await getJson<AiFlag>(kv, `flag:${name}`)) ?? { enabled: false, updated_at: null };
}

export async function setAiFlag(
  kv: KVNamespace,
  enabled: boolean,
  name: AiFlagName = 'ff_ai_progress',
): Promise<AiFlag> {
  const flag: AiFlag = { enabled, updated_at: new Date().toISOString() };
  await kv.put(`flag:${name}`, JSON.stringify(flag));
  return flag;
}

/** Every AI consent given for a student, oldest first. */
export async function aiConsentHistory(kv: KVNamespace, studentId: string): Promise<AiConsentRecord[]> {
  return (await getJson<AiConsentRecord[]>(kv, consentKey(studentId))) ?? [];
}

/** The active, unrestricted primary guardian link; null while access is frozen. */
export async function primaryLink(kv: KVNamespace, studentId: string): Promise<StudentLinkRecord | null> {
  const links = await linksForStudent(kv, studentId);
  return links.find((l) => l.is_primary_guardian && l.status === 'active' && !l.is_restricted) ?? null;
}

export async function aiConsentFor(kv: KVNamespace, studentId: string) {
  const [link, records, version] = await Promise.all([
    primaryLink(kv, studentId),
    aiConsentHistory(kv, studentId),
    aiNoticeVersion(kv),
  ]);
  const last = records.at(-1) ?? null;
  const accepted =
    link != null &&
    last != null &&
    last.revoked_at == null &&
    last.link_id === link.id &&
    last.notice_version === version;
  const status: AiConsentStatus = accepted ? 'accepted' : last?.revoked_at ? 'withdrawn' : 'none';
  return {
    status,
    accepted_at: accepted ? last.accepted_at : null,
    revoked_at: status === 'withdrawn' ? last!.revoked_at : null,
    primary: link,
  };
}

export async function isPrimaryGuardian(kv: KVNamespace, userId: string, studentId: string): Promise<boolean> {
  const [contact, link] = await Promise.all([findLinkedContactByUserId(kv, userId), primaryLink(kv, studentId)]);
  return contact != null && link?.linked_contact_id === contact.id;
}

/** The caller has checked that the user is the primary guardian. */
export async function acceptAiConsent(kv: KVNamespace, studentId: string): Promise<void> {
  const current = await aiConsentFor(kv, studentId);
  if (current.status === 'accepted' || !current.primary) return;
  const records = await aiConsentHistory(kv, studentId);
  records.push({
    link_id: current.primary.id,
    linked_contact_id: current.primary.linked_contact_id,
    notice_version: await aiNoticeVersion(kv),
    accepted_at: new Date().toISOString(),
    revoked_at: null,
  });
  await kv.put(consentKey(studentId), JSON.stringify(records));
}

/** Ends consent. Also called when the primary guardian is revoked or changed. */
export async function endAiConsent(
  kv: KVNamespace,
  studentId: string,
  endedBy: ConsentEndedBy = 'guardian',
): Promise<boolean> {
  const records = await aiConsentHistory(kv, studentId);
  const last = records.at(-1);
  if (!last || last.revoked_at) return false;
  last.revoked_at = new Date().toISOString();
  last.ended_by = endedBy;
  await kv.put(consentKey(studentId), JSON.stringify(records));
  return true;
}

export async function adminAiConsentsView(kv: KVNamespace) {
  const students = await listStudents(kv);
  return Promise.all(
    students.map(async (s) => {
      const consent = await aiConsentFor(kv, s.id);
      const [klass, division] = await Promise.all([getClass(kv, s.class_id), getDivision(kv, s.division_id)]);
      const guardian = consent.primary ? await getLinkedContact(kv, consent.primary.linked_contact_id) : null;
      return {
        student_id: s.id,
        name: s.name,
        class_name: klass?.name ?? '',
        division_name: division?.name ?? '',
        primary_guardian: guardian?.display_name ?? null,
        status: consent.status,
        accepted_at: consent.accepted_at,
        revoked_at: consent.revoked_at,
      };
    }),
  );
}
