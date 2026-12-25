/**
 * F45 — urgent messages from the office: a sudden holiday, an early closing, a bus or safety
 * problem. They stay on top of the app until the person confirms them.
 */
import { withKeyLock } from '../../lib/key-lock';
import { newDatedId } from '../../lib/dated-keys';
import { schoolNow, todayIst } from '../fees/fees-store';
import { linkedContactStudentView } from '../roster/roster-store';

export const EMERGENCY_KINDS = ['holiday', 'closing_early', 'bus', 'safety', 'other'] as const;
export type EmergencyKind = (typeof EMERGENCY_KINDS)[number];

/** Teachers are always told too. */
export type EmergencyAudience =
  | { type: 'school' }
  | { type: 'classes'; class_ids: string[] }
  | { type: 'bus_route'; route_id: string };

/** One of the two may be empty; the other is then shown to everyone. */
export type EmergencyText = { en: string; ml: string };

type Update = { state: 'active' | 'clear'; text: EmergencyText; at: string; by: string };

export type EmergencyMessage = {
  id: string;
  /** Made by the office's browser, so sending again after a lost reply does not send it twice. */
  request_id: string;
  kind: EmergencyKind;
  audience: EmergencyAudience;
  /** Oldest first. People confirm the last one; its number is the version. */
  updates: Update[];
};

const LIST_KEY = 'emergency:list';
const KEEP_MS = 180 * 24 * 60 * 60 * 1000;
export const KEEP_S = KEEP_MS / 1000;
/** Shown in the app for two days after the last update. */
const SHOWN_MS = 48 * 60 * 60 * 1000;
const MAX_MESSAGES = 100;
export const MAX_UPDATES = 20;

const forKey = (userId: string) => `emergency:for:${userId}`;
const seenPrefix = (id: string, version: number) => `emergency:seen:${id}:${version}:`;

export const latest = (m: EmergencyMessage) => m.updates[m.updates.length - 1]!;
export const versionOf = (m: EmergencyMessage) => m.updates.length;
export const isShown = (m: EmergencyMessage) => Date.parse(latest(m).at) + SHOWN_MS > schoolNow().getTime();

/** Newest first. One record, so that every phone asking "is there anything?" costs one read. */
export async function listEmergencies(kv: KVNamespace): Promise<EmergencyMessage[]> {
  const raw = await kv.get(LIST_KEY);
  return raw ? (JSON.parse(raw) as EmergencyMessage[]) : [];
}

export const getEmergency = async (kv: KVNamespace, id: string) =>
  (await listEmergencies(kv)).find((m) => m.id === id) ?? null;

/** Reads past the per-request cache, as another request may have written while this one waited. */
function changeList<T>(kv: KVNamespace, change: (list: EmergencyMessage[]) => { list?: EmergencyMessage[]; result: T }) {
  return withKeyLock(LIST_KEY, async () => {
    const raw = await kv.get(LIST_KEY, { type: 'text' });
    const { list, result } = change(raw ? (JSON.parse(raw) as EmergencyMessage[]) : []);
    if (list) {
      const oldest = schoolNow().getTime() - KEEP_MS;
      const kept = list.filter((m) => Date.parse(latest(m).at) > oldest).slice(0, MAX_MESSAGES);
      await kv.put(LIST_KEY, JSON.stringify(kept), { expirationTtl: KEEP_S });
    }
    return result;
  });
}

export function createEmergency(
  kv: KVNamespace,
  input: Pick<EmergencyMessage, 'request_id' | 'kind' | 'audience'> & { text: EmergencyText; by: string },
): Promise<{ message: EmergencyMessage; created: boolean }> {
  return changeList<{ message: EmergencyMessage; created: boolean }>(kv, (list) => {
    const same = list.find((m) => m.request_id === input.request_id);
    if (same) return { result: { message: same, created: false } };
    const { text, by, ...rest } = input;
    const message: EmergencyMessage = {
      id: newDatedId(todayIst()),
      ...rest,
      updates: [{ state: 'active', text, at: schoolNow().toISOString(), by }],
    };
    return { list: [message, ...list], result: { message, created: true } };
  });
}

/** Null when it is no longer shown, or someone else has updated it in the meantime. */
export function updateEmergency(
  kv: KVNamespace,
  id: string,
  input: { version: number; state: Update['state']; text: EmergencyText; by: string },
): Promise<EmergencyMessage | null> {
  return changeList<EmergencyMessage | null>(kv, (list) => {
    const old = list.find((m) => m.id === id);
    if (!old || !isShown(old) || versionOf(old) !== input.version || input.version >= MAX_UPDATES) return { result: null };
    const { state, text, by } = input;
    const message = { ...old, updates: [...old.updates, { state, text, at: schoolNow().toISOString(), by }] };
    return { list: list.map((m) => (m.id === id ? message : m)), result: message };
  });
}

type Received = { id: string; student_ids: string[] };

/** Notes that this message is for this family, for these children. */
export async function addForFamily(kv: KVNamespace, userId: string, id: string, studentIds: string[]): Promise<void> {
  const raw = await kv.get(forKey(userId), { type: 'text' });
  const list = raw ? (JSON.parse(raw) as Received[]) : [];
  const old = list.find((r) => r.id === id);
  const missing = studentIds.filter((s) => !old?.student_ids.includes(s));
  if (missing.length === 0) return;
  const next = { id, student_ids: [...(old?.student_ids ?? []), ...missing] };
  await kv.put(forKey(userId), JSON.stringify([next, ...list.filter((r) => r.id !== id)].slice(0, MAX_MESSAGES)), {
    expirationTtl: KEEP_S,
  });
}

/** F31 — part of erasing an account. */
export const deleteForFamily = (kv: KVNamespace, userId: string) => kv.delete(forKey(userId));

async function isForParent(kv: KVNamespace, userId: string, id: string): Promise<boolean> {
  const raw = await kv.get(forKey(userId));
  const mine = (raw ? (JSON.parse(raw) as Received[]) : []).find((r) => r.id === id);
  for (const studentId of mine?.student_ids ?? []) {
    // Access may have ended since.
    if ((await linkedContactStudentView(kv, userId, studentId)).ok) return true;
  }
  return false;
}

/** F48 — the last word of every message that was for this child. The caller has checked the link. */
export async function emergenciesOfChild(kv: KVNamespace, userId: string, studentId: string) {
  const raw = await kv.get(forKey(userId));
  const received = raw ? (JSON.parse(raw) as Received[]) : [];
  const ids = new Set(received.filter((r) => r.student_ids.includes(studentId)).map((r) => r.id));
  if (ids.size === 0) return [];
  return (await listEmergencies(kv)).filter((m) => ids.has(m.id)).map((m) => {
    const { state, text, at } = latest(m);
    return { id: m.id, state, text, at };
  });
}

/** What this person has to see now, newest first. Teachers see every message. */
export async function emergenciesFor(kv: KVNamespace, userId: string, isParent: boolean) {
  const out = [];
  for (const message of (await listEmergencies(kv)).filter(isShown)) {
    if (isParent && !(await isForParent(kv, userId, message.id))) continue;
    const { state, text, at } = latest(message);
    const version = versionOf(message);
    const seen_at = await kv.get(`${seenPrefix(message.id, version)}${userId}`);
    out.push({ id: message.id, kind: message.kind, version, state, text, sent_at: at, seen_at });
  }
  return out;
}

export async function confirmSeen(kv: KVNamespace, id: string, version: number, userId: string): Promise<void> {
  const key = `${seenPrefix(id, version)}${userId}`;
  if (await kv.get(key)) return;
  const at = schoolNow().toISOString();
  await kv.put(key, at, { metadata: { at }, expirationTtl: KEEP_S });
}

/** When each person confirmed the last update, by account id. */
export async function seenBy(kv: KVNamespace, message: EmergencyMessage): Promise<Map<string, string>> {
  const prefix = seenPrefix(message.id, versionOf(message));
  const out = new Map<string, string>();
  let cursor: string | undefined;
  do {
    const page = await kv.list<{ at: string }>({ prefix, cursor });
    for (const { name, metadata } of page.keys) if (metadata) out.set(name.slice(prefix.length), metadata.at);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}
