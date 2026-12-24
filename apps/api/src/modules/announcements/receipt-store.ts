/**
 * F38 — who opened an office announcement, and who confirmed it.
 *
 * One key per reader, so a whole school opening a notice at once never writes to the same key.
 * Records end 180 days after the notice went out. That is shorter than any retention period for
 * announcements, so none outlives its notice, and none outlives an erased guardian for long: it
 * holds an account id and two times, never a name.
 */
import { schoolNow } from '../fees/fees-store';
import type { OpBudget } from '../retention/expire';
import { withKeyLock } from '../../lib/key-lock';

export type Receipt = { read_at: string; acknowledged_at: string | null };

const TRACKED_MS = 180 * 24 * 60 * 60 * 1000;

const noticeKeys = (announcementId: string) => `announce:receipt:${announcementId}:`;
const receiptKey = (announcementId: string, userId: string) => `${noticeKeys(announcementId)}${userId}`;
const trackedUntil = (publishedAt: string) => Date.parse(publishedAt) + TRACKED_MS;

/** False once the records of this notice have ended. */
export const isTracked = (publishedAt: string) => trackedUntil(publishedAt) > schoolNow().getTime();

export async function getReceipt(kv: KVNamespace, announcementId: string, userId: string): Promise<Receipt | null> {
  // A typed read skips the per-request cache, so work that waited for the lock sees the latest record.
  const raw = await kv.get(receiptKey(announcementId, userId), { type: 'text' });
  return raw ? (JSON.parse(raw) as Receipt) : null;
}

/** Adds what this reader did with each office notice; null when that is not recorded. */
export async function withReceipts<T extends { id: string; published_at: string }>(
  kv: KVNamespace,
  userId: string,
  notices: (T & { from_office?: boolean })[],
) {
  return Promise.all(
    notices.map(async (notice) => ({
      ...notice,
      receipt:
        notice.from_office === false || !isTracked(notice.published_at)
          ? null
          : ((await getReceipt(kv, notice.id, userId)) ?? { read_at: null, acknowledged_at: null }),
    })),
  );
}

/** Keeps the first time of each: opening a notice again changes nothing. */
export async function saveReceipt(
  kv: KVNamespace,
  notice: { id: string; published_at: string },
  userId: string,
  acknowledge: boolean,
): Promise<Receipt> {
  const key = receiptKey(notice.id, userId);
  return withKeyLock(key, async () => {
    const saved = await getReceipt(kv, notice.id, userId);
    if (saved && (saved.acknowledged_at || !acknowledge)) return saved;
    const now = schoolNow().toISOString();
    const next: Receipt = { read_at: saved?.read_at ?? now, acknowledged_at: acknowledge ? now : null };
    await kv.put(key, JSON.stringify(next), {
      metadata: next,
      // KV refuses an expiry less than a minute away.
      expiration: Math.max(Math.ceil(trackedUntil(notice.published_at) / 1000), Math.ceil(Date.now() / 1000) + 90),
    });
    return next;
  });
}

/** Every receipt of one notice by account id, without reading each one. */
export async function listReceipts(kv: KVNamespace, announcementId: string): Promise<Map<string, Receipt>> {
  const prefix = noticeKeys(announcementId);
  const out = new Map<string, Receipt>();
  let cursor: string | undefined;
  do {
    const page = await kv.list<Receipt>({ prefix, cursor });
    for (const { name, metadata } of page.keys) if (metadata) out.set(name.slice(prefix.length), metadata);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/** F31 — for a notice sent to one family, so there are only a few. False when the budget ran out. */
export async function deleteReceipts(kv: KVNamespace, announcementId: string, budget: OpBudget): Promise<boolean> {
  if (!budget.take(1)) return false;
  const { keys } = await kv.list({ prefix: noticeKeys(announcementId) });
  if (!budget.take(keys.length)) return false;
  for (const { name } of keys) await kv.delete(name);
  return true;
}
