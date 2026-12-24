/**
 * F39 — who to call in an emergency, and allergies or conditions the school must know about. A
 * guardian fills this in; the office and the child's class teacher read it. All of it is optional.
 */
import { withKeyLock } from '../../lib/key-lock';

export type EmergencyContact = { name: string; relation: string; phone: string };

export type ProfileInput = {
  /** In the order in which they should be called. */
  contacts: EmergencyContact[];
  allergies: string;
  conditions: string;
  /** What the school should do. */
  instructions: string;
};

export type HealthProfile = ProfileInput & { updated_at: string | null };

const PREFIX = 'child-health:profile:';
const profileKey = (studentId: string) => `${PREFIX}${studentId}`;

const EMPTY: HealthProfile = { contacts: [], allergies: '', conditions: '', instructions: '', updated_at: null };

export const hasAlert = (p: ProfileInput) => Boolean(p.allergies || p.conditions || p.instructions);

export async function getProfile(kv: KVNamespace, studentId: string): Promise<HealthProfile> {
  const raw = await kv.get(profileKey(studentId));
  return raw ? (JSON.parse(raw) as HealthProfile) : EMPTY;
}

/** `base` is the version the guardian was looking at, so one guardian never overwrites another unseen. */
export async function saveProfile(
  kv: KVNamespace,
  studentId: string,
  input: ProfileInput,
  base: string | null,
): Promise<boolean> {
  return withKeyLock(profileKey(studentId), async () => {
    const current = await getProfile(kv, studentId);
    if (current.updated_at !== base) return false;
    const now = Date.now();
    const next: HealthProfile = {
      ...input,
      // Never the same as the version it replaces.
      updated_at: new Date(base && Date.parse(base) >= now ? Date.parse(base) + 1 : now).toISOString(),
    };
    await kv.put(profileKey(studentId), JSON.stringify(next), { metadata: { alert: hasAlert(next) } });
    return true;
  });
}

/** Children with an allergy, condition or instruction; the others are not read. */
export async function childrenWithAlert(kv: KVNamespace): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page: KVNamespaceListResult<{ alert?: boolean }> = await kv.list({ prefix: PREFIX, cursor });
    for (const { name, metadata } of page.keys) if (metadata?.alert) ids.push(name.slice(PREFIX.length));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return ids;
}

export const deleteProfile = (kv: KVNamespace, studentId: string) => kv.delete(profileKey(studentId));
