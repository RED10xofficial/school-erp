/** F45 — alerts held back in quiet hours: one record per person, so they get one alert afterwards. */
import { withKeyLock } from '../../lib/key-lock';

export type WaitingAlert = { alert: string; student_id: string | null };
type Waiting = { due_at: string; alerts: WaitingAlert[] };

const PREFIX = 'push:waiting:';
/** From two on the phone shows one summary, so older ones are not missed. */
const MAX_ALERTS = 10;
const TTL_S = 60 * 60 * 24 * 30;

const isSame = (a: WaitingAlert, b: WaitingAlert) => a.alert === b.alert && a.student_id === b.student_id;

export function holdAlert(kv: KVNamespace, userId: string, alert: WaitingAlert, dueAt: string): Promise<void> {
  const key = `${PREFIX}${userId}`;
  return withKeyLock(key, async () => {
    const raw = await kv.get(key, { type: 'text' });
    const saved = raw ? (JSON.parse(raw) as Waiting) : null;
    if (saved?.alerts.some((a) => isSame(a, alert))) return;
    const alerts = [...(saved?.alerts ?? []), alert].slice(-MAX_ALERTS);
    // The earlier time wins: the other alerts may go then.
    const due_at = saved && saved.due_at < dueAt ? saved.due_at : dueAt;
    await kv.put(key, JSON.stringify({ due_at, alerts }), { metadata: { due_at }, expirationTtl: TTL_S });
  });
}

/** People whose waiting time is over, at most `max`. */
export async function dueUserIds(kv: KVNamespace, now: string, max: number): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await kv.list<{ due_at: string }>({ prefix: PREFIX, cursor });
    for (const { name, metadata } of page.keys) {
      if (metadata && metadata.due_at <= now) out.push(name.slice(PREFIX.length));
      if (out.length === max) return out;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/** Takes the alerts out, so that a failure later never sends them twice. */
export async function takeWaiting(kv: KVNamespace, userId: string): Promise<WaitingAlert[]> {
  const key = `${PREFIX}${userId}`;
  return withKeyLock(key, async () => {
    const raw = await kv.get(key, { type: 'text' });
    if (!raw) return [];
    await kv.delete(key);
    return (JSON.parse(raw) as Waiting).alerts;
  });
}

export const deleteWaiting = (kv: KVNamespace, userId: string) => kv.delete(`${PREFIX}${userId}`);
