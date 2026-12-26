/** F57 — the school's own papers (handbook, rules, uniform list), for every family to read. */
import { withKeyLock } from '../../lib/key-lock';
import { schoolNow } from '../fees/fees-store';
import { claimFiles, dropFiles, takeFiles, type FileRef } from '../files/file-store';

export type HandbookItem = { id: string; title: string; file: FileRef; added_at: string };

export const MAX_HANDBOOK = 30;
const KEY = 'docs:handbook';

/** Newest first. */
export async function listHandbook(kv: KVNamespace): Promise<HandbookItem[]> {
  const raw = await kv.get(KEY);
  return raw ? (JSON.parse(raw) as HandbookItem[]) : [];
}

export async function addToHandbook(kv: KVNamespace, adminUserId: string, input: { title: string; file: string }) {
  return withKeyLock(KEY, async () => {
    const items = await listHandbook(kv);
    if (items.length >= MAX_HANDBOOK) return { ok: false as const, code: 'TOO_MANY' as const };
    const file = (await takeFiles(kv, adminUserId, [input.file]))?.[0];
    if (!file) return { ok: false as const, code: 'BAD_FILES' as const };
    const item = { id: `hb_${crypto.randomUUID().slice(0, 12)}`, title: input.title, file, added_at: schoolNow().toISOString() };
    await kv.put(KEY, JSON.stringify([item, ...items]));
    await claimFiles(kv, [file], { kind: 'handbook', id: item.id });
    return { ok: true as const, item };
  });
}

export async function removeFromHandbook(kv: KVNamespace, id: string): Promise<boolean> {
  return withKeyLock(KEY, async () => {
    const items = await listHandbook(kv);
    const item = items.find((i) => i.id === id);
    if (!item) return false;
    await kv.put(KEY, JSON.stringify(items.filter((i) => i !== item)));
    await dropFiles(kv, [item.file]);
    return true;
  });
}

/** Any signed-in person may read it, while it is there. */
export const isInHandbook = async (kv: KVNamespace, fileId: string) =>
  (await listHandbook(kv)).some((i) => i.file.id === fileId);
