/**
 * F48 — the alerts of the last 30 days, so that they can be read again in the inbox, also by
 * families without phone alerts. Only which alert it was, never what the school wrote.
 *
 * One key per alert, so two alerts at once never write to the same key; KV deletes them itself.
 */
import { schoolNow } from '../fees/fees-store';
import type { ErasedPart, OpBudget } from '../retention/expire';

export const KEPT_DAYS = 30;
/** Older items are never marked as new; also how long "last opened" is kept. */
export const NEW_DAYS = 7;
const DAY_S = 24 * 60 * 60;

const alertKeys = (studentId: string) => `inbox:alert:${studentId}:`;
const seenKeys = (studentId: string) => `inbox:seen:${studentId}:`;
const ALL = '-';

export type LoggedAlert = { id: string; at: string; alert: string };

/** `contactId` when it is for one guardian only. */
export async function logAlert(kv: KVNamespace, studentId: string, alert: string, contactId?: string): Promise<void> {
  const id = [schoolNow().toISOString(), alert, contactId ?? ALL].join('|');
  await kv.put(`${alertKeys(studentId)}${id}`, '1', { expirationTtl: KEPT_DAYS * DAY_S });
}

async function names(kv: KVNamespace, prefix: string): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const page: KVNamespaceListResult<unknown> = await kv.list({ prefix, cursor });
    out.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/** What this guardian was told about the child. */
export async function loggedAlerts(kv: KVNamespace, studentId: string, contactId: string): Promise<LoggedAlert[]> {
  const prefix = alertKeys(studentId);
  return (await names(kv, prefix)).flatMap((name) => {
    const id = name.slice(prefix.length);
    const [at, alert, only] = id.split('|') as [string, string, string];
    return only === ALL || only === contactId ? [{ id, at, alert }] : [];
  });
}

/** Everything later than this is new to the person. */
export async function newSince(kv: KVNamespace, studentId: string, userId: string): Promise<string> {
  const oldest = new Date(schoolNow().getTime() - NEW_DAYS * DAY_S * 1000).toISOString();
  const seen = await kv.get(`${seenKeys(studentId)}${userId}`);
  return seen && seen > oldest ? seen : oldest;
}

export async function saveSeen(kv: KVNamespace, studentId: string, userId: string, until: string): Promise<void> {
  const now = schoolNow().toISOString();
  const at = until < now ? until : now;
  if (at <= (await newSince(kv, studentId, userId))) return;
  await kv.put(`${seenKeys(studentId)}${userId}`, at, { expirationTtl: NEW_DAYS * DAY_S });
}

/** F31. */
export async function eraseStudentInbox(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  let deleted = 0;
  for (const prefix of [alertKeys(studentId), seenKeys(studentId)]) {
    if (!budget.take(1)) return { deleted, complete: false };
    for (const name of await names(kv, prefix)) {
      if (!budget.take(1)) return { deleted, complete: false };
      await kv.delete(name);
      deleted += 1;
    }
  }
  return { deleted, complete: true };
}
