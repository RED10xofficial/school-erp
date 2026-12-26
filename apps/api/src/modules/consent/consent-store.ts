/**
 * F28 — privacy notice consents, given by the primary guardian for each child (KV).
 * `core` is needed to use the app: withdrawing it freezes the child's access (F4 rule).
 * `photos` and `marketing` are optional. AI consent has its own notice and store (F16) and is
 * only read and ended from here, so there is one place that decides whether AI may run.
 */
import {
  aiConsentFor,
  aiConsentHistory,
  aiNoticeVersion,
  endAiConsent,
  primaryLink,
  type ConsentEndedBy,
} from '../ai/consent-store';
import {
  getClass,
  getDivision,
  getLinkedContact,
  listAllStudents,
  type StudentLinkRecord,
} from '../roster/roster-store';

/** Bump when the notice wording changes in meaning; every primary guardian is then asked again. */
export const PRIVACY_NOTICE_VERSION = '18';

export const CONSENT_PURPOSES = ['core', 'photos', 'ai', 'marketing'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
/** Purposes kept in this store. */
type PrivacyPurpose = Exclude<ConsentPurpose, 'ai'>;

export const NOTICE_LANGUAGES = ['en', 'ml'] as const;
export type NoticeLanguage = (typeof NOTICE_LANGUAGES)[number];

export type ConsentStatus = 'accepted' | 'withdrawn' | 'none';

/** Proof of consent, newest last: records are closed, never removed. */
type ConsentRecord = {
  purpose: PrivacyPurpose;
  link_id: string;
  linked_contact_id: string;
  notice_version: string;
  /** Language the notice was shown in. */
  language: NoticeLanguage;
  /** Null when core was refused without ever being accepted in the app. */
  accepted_at: string | null;
  revoked_at: string | null;
  ended_by: ConsentEndedBy | null;
};

type PurposeState = { status: ConsentStatus; accepted_at: string | null };

const recordsKey = (studentId: string) => `consent:privacy:${studentId}`;
const CONTACT_KEY = 'consent:contact';

/** Typed reads skip the per-request cache, so a withdrawal counts at once. */
async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key, { type: 'text' });
  return raw ? (JSON.parse(raw) as T) : null;
}

async function readRecords(kv: KVNamespace, studentId: string): Promise<ConsentRecord[]> {
  return (await getJson<ConsentRecord[]>(kv, recordsKey(studentId))) ?? [];
}

function stateOf(
  records: ConsentRecord[],
  purpose: PrivacyPurpose,
  link: StudentLinkRecord | null,
): PurposeState {
  const last = records.filter((r) => r.purpose === purpose).at(-1);
  if (!last) return { status: 'none', accepted_at: null };
  if (!last.revoked_at) {
    const valid = link?.id === last.link_id && last.notice_version === PRIVACY_NOTICE_VERSION;
    return valid ? { status: 'accepted', accepted_at: last.accepted_at } : { status: 'none', accepted_at: null };
  }
  // Once the school has restored access, or named another guardian, the question is open again.
  const reopened = link != null && (purpose === 'core' || link.id !== last.link_id);
  return {
    status: last.ended_by === 'guardian' && !reopened ? 'withdrawn' : 'none',
    accepted_at: null,
  };
}

export async function consentsFor(kv: KVNamespace, studentId: string) {
  const [primary, records, ai] = await Promise.all([
    primaryLink(kv, studentId),
    readRecords(kv, studentId),
    aiConsentFor(kv, studentId),
  ]);
  const states: Record<ConsentPurpose, PurposeState> = {
    core: stateOf(records, 'core', primary),
    photos: stateOf(records, 'photos', primary),
    ai: { status: ai.status, accepted_at: ai.accepted_at },
    marketing: stateOf(records, 'marketing', primary),
  };
  return { primary, states };
}

export const noticeVersion = async (kv: KVNamespace, purpose: ConsentPurpose) =>
  purpose === 'ai' ? aiNoticeVersion(kv) : PRIVACY_NOTICE_VERSION;

/** Records a decision. The caller has checked that `link` is the caller's own primary link. */
export async function recordConsent(
  kv: KVNamespace,
  link: StudentLinkRecord,
  purpose: PrivacyPurpose,
  granted: boolean,
  language: NoticeLanguage,
): Promise<void> {
  const records = await readRecords(kv, link.student_id);
  const now = new Date().toISOString();
  const open = records.filter((r) => r.purpose === purpose && !r.revoked_at);
  const current = open.find((r) => r.link_id === link.id && r.notice_version === PRIVACY_NOTICE_VERSION);
  if (granted && current) return;
  if (!granted && open.length === 0 && purpose !== 'core') return;

  // Also closes an acceptance of an older notice, so at most one record per purpose is open.
  for (const record of open) {
    record.revoked_at = now;
    record.ended_by = 'guardian';
  }
  if (granted || open.length === 0) {
    records.push({
      purpose,
      link_id: link.id,
      linked_contact_id: link.linked_contact_id,
      notice_version: PRIVACY_NOTICE_VERSION,
      language,
      accepted_at: granted ? now : null,
      revoked_at: granted ? null : now,
      ended_by: granted ? null : 'guardian',
    });
  }
  await kv.put(recordsKey(link.student_id), JSON.stringify(records));
}

/** Ends every consent for a child, AI included: access was frozen or the primary guardian changed. */
export async function endAllConsents(kv: KVNamespace, studentId: string, endedBy: ConsentEndedBy): Promise<void> {
  await endAiConsent(kv, studentId, endedBy);
  const records = await readRecords(kv, studentId);
  const open = records.filter((r) => !r.revoked_at);
  if (open.length === 0) return;
  const now = new Date().toISOString();
  for (const record of open) {
    record.revoked_at = now;
    record.ended_by = endedBy;
  }
  await kv.put(recordsKey(studentId), JSON.stringify(records));
}

// --- Admin ---

export async function adminConsentsView(kv: KVNamespace) {
  const students = (await listAllStudents(kv)).filter((s) => s.status === 'active');
  return Promise.all(
    students.map(async (s) => {
      const [{ primary, states }, klass, division] = await Promise.all([
        consentsFor(kv, s.id),
        getClass(kv, s.class_id),
        getDivision(kv, s.division_id),
      ]);
      const guardian = primary ? await getLinkedContact(kv, primary.linked_contact_id) : null;
      return {
        student_id: s.id,
        name: s.name,
        class_name: klass?.name ?? '',
        division_name: division?.name ?? '',
        primary_guardian: guardian?.display_name ?? null,
        frozen: s.frozen,
        core: states.core.status,
        photos: states.photos.status,
        ai: states.ai.status,
        marketing: states.marketing.status,
      };
    }),
  );
}

/** Every decision for one child, newest first, with who made it and on which notice. */
export async function consentLog(kv: KVNamespace, studentId: string) {
  const [privacy, ai] = await Promise.all([readRecords(kv, studentId), aiConsentHistory(kv, studentId)]);
  const records = [
    ...privacy,
    ...ai.map((r) => ({ ...r, purpose: 'ai' as const, language: null, ended_by: r.ended_by ?? null })),
  ];
  const rows = await Promise.all(
    records.map(async (r) => ({
      purpose: r.purpose,
      guardian: (await getLinkedContact(kv, r.linked_contact_id))?.display_name ?? null,
      notice_version: r.notice_version,
      language: r.language,
      accepted_at: r.accepted_at,
      revoked_at: r.revoked_at,
      ended_by: r.ended_by,
    })),
  );
  const at = (r: (typeof rows)[number]) => r.accepted_at ?? r.revoked_at ?? '';
  return rows.sort((a, b) => at(b).localeCompare(at(a)));
}

/** Who parents can ask about their data; shown in the notice. */
export type PrivacyContact = { name: string; email: string; phone: string };

export function getPrivacyContact(kv: KVNamespace): Promise<PrivacyContact | null> {
  return getJson<PrivacyContact>(kv, CONTACT_KEY);
}

export async function setPrivacyContact(kv: KVNamespace, contact: PrivacyContact): Promise<void> {
  await kv.put(CONTACT_KEY, JSON.stringify(contact));
}
