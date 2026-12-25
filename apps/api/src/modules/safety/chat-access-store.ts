/**
 * F46 — the principal opens a chat. The office cannot read chats: only the principal can, one chat
 * at a time, for a written reason and for one hour. Each opening is kept here (not only in the
 * activity log) and is shown to the family and the teacher, unless telling them could put a child
 * at risk.
 */
import { withKeyLock } from '../../lib/key-lock';
import { getChatThread, studentThreads, threadMessages } from '../chat/chat-store';
import { principalUserId } from '../exams/report-card-store';
import { collectExpired, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import { getStudent, getSubject, listAdmins } from '../roster/roster-store';
import { personName } from './case-store';

export type ChatAccess = {
  id: string;
  thread_id: string;
  student_id: string;
  subject_id: string;
  opened_by: string;
  reason: string;
  opened_at: string;
  ends_at: string;
  /** Not shown to the family and the teacher yet. */
  hidden: boolean;
  told_at: string | null;
};

const OPEN_FOR_MS = 60 * 60 * 1000;
/** Newest messages shown, to stay below the KV limit of one request. */
const MESSAGES_SHOWN = 300;
const LIST_SHOWN = 100;

const itemKey = (id: string) => `chataccess:item:${id}`;
const threadKey = (threadId: string) => `chataccess:thread:${threadId}:ids`;
/** Newest first. */
const ALL_KEY = 'chataccess:ids';

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}
const getIds = async (kv: KVNamespace, key: string) => (await getJson<string[]>(kv, key)) ?? [];
const save = (kv: KVNamespace, row: ChatAccess) => kv.put(itemKey(row.id), JSON.stringify(row));

async function loadRows(kv: KVNamespace, ids: string[]): Promise<ChatAccess[]> {
  const rows = await Promise.all(ids.map((id) => getJson<ChatAccess>(kv, itemKey(id))));
  return rows.filter((row): row is ChatAccess => row != null);
}

const prependId = (kv: KVNamespace, key: string, id: string) =>
  withKeyLock(key, async () => kv.put(key, JSON.stringify([id, ...(await getIds(kv, key))])));

type Failure = 'NO_PRINCIPAL' | 'NOT_PRINCIPAL' | 'NOT_FOUND' | 'ENDED';
type Result<T> = ({ ok: true } & T) | { ok: false; code: Failure };

async function onlyPrincipal(kv: KVNamespace, userId: string): Promise<{ ok: true } | { ok: false; code: Failure }> {
  const principal = await principalUserId(kv);
  if (principal === null) return { ok: false, code: 'NO_PRINCIPAL' };
  return principal === userId ? { ok: true } : { ok: false, code: 'NOT_PRINCIPAL' };
}

/** The child's chats by subject, to choose from. Says nothing about what is in them. */
export async function chatsOfStudent(
  kv: KVNamespace,
  userId: string,
  studentId: string,
): Promise<Result<{ data: { thread_id: string; subject_name: string }[] }>> {
  const allowed = await onlyPrincipal(kv, userId);
  if (!allowed.ok) return allowed;
  const threads = (await studentThreads(kv, studentId)).filter((t) => t.last_message_at);
  const data = await Promise.all(
    threads.map(async (t) => ({ thread_id: t.id, subject_name: (await getSubject(kv, t.subject_id))?.name ?? '' })),
  );
  return { ok: true, data };
}

export async function openChat(
  kv: KVNamespace,
  userId: string,
  input: { thread_id: string; reason: string; hidden: boolean },
): Promise<Result<{ row: ChatAccess }>> {
  const allowed = await onlyPrincipal(kv, userId);
  if (!allowed.ok) return allowed;
  const thread = await getChatThread(kv, input.thread_id);
  if (!thread) return { ok: false, code: 'NOT_FOUND' };
  const now = Date.now();
  const row: ChatAccess = {
    id: `cacc_${crypto.randomUUID().slice(0, 12)}`,
    thread_id: thread.id,
    student_id: thread.student_id,
    subject_id: thread.subject_id,
    opened_by: userId,
    reason: input.reason,
    opened_at: new Date(now).toISOString(),
    ends_at: new Date(now + OPEN_FOR_MS).toISOString(),
    hidden: input.hidden,
    told_at: null,
  };
  // Written first: nothing can be read before the record exists.
  await save(kv, row);
  await prependId(kv, ALL_KEY, row.id);
  await prependId(kv, threadKey(thread.id), row.id);
  return { ok: true, row };
}

/** The messages, while the hour lasts, for the principal who opened the chat. */
export async function readOpenedChat(kv: KVNamespace, userId: string, id: string) {
  const allowed = await onlyPrincipal(kv, userId);
  if (!allowed.ok) return allowed;
  const row = await getJson<ChatAccess>(kv, itemKey(id));
  if (!row || row.opened_by !== userId) return { ok: false as const, code: 'NOT_FOUND' as const };
  if (row.ends_at <= new Date().toISOString()) return { ok: false as const, code: 'ENDED' as const };
  // One more than shown, to know whether there are older ones.
  const messages = await threadMessages(kv, row.thread_id, null, MESSAGES_SHOWN + 1);
  const shown = messages.slice(-MESSAGES_SHOWN);
  const people = new Map(shown.map((m) => [m.sender_user_id, m.sender_role]));
  const names = new Map(
    await Promise.all([...people].map(async ([user, role]) => [user, await personName(kv, user, role)] as const)),
  );
  return {
    ok: true as const,
    ends_at: row.ends_at,
    more: messages.length > shown.length,
    data: shown.map((m) => ({
      id: m.id,
      name: names.get(m.sender_user_id) ?? null,
      role: m.sender_role,
      body: m.body,
      files: m.files ?? [],
      created_at: m.created_at,
    })),
  };
}

/** F47 — true while this account may read the chat, for its files. */
export async function hasOpenedChat(kv: KVNamespace, userId: string, threadId: string): Promise<boolean> {
  if (!(await onlyPrincipal(kv, userId)).ok) return false;
  const now = new Date().toISOString();
  const rows = await loadRows(kv, await getIds(kv, threadKey(threadId)));
  return rows.some((row) => row.opened_by === userId && row.ends_at > now);
}

/** The reason for silence is over: the family and the teacher see the opening from now on. */
export async function tellFamily(kv: KVNamespace, userId: string, id: string): Promise<Result<{ row: ChatAccess }>> {
  const allowed = await onlyPrincipal(kv, userId);
  if (!allowed.ok) return allowed;
  return withKeyLock(itemKey(id), async () => {
    const row = await getJson<ChatAccess>(kv, itemKey(id));
    if (!row) return { ok: false as const, code: 'NOT_FOUND' as const };
    const next = row.hidden ? { ...row, hidden: false, told_at: new Date().toISOString() } : row;
    await save(kv, next);
    return { ok: true as const, row: next };
  });
}

/**
 * Every opening, for the whole office, so that the principal's use is seen by others too. While one
 * is hidden, only the principal sees which child it is about and why.
 */
export async function accessList(kv: KVNamespace, userId: string) {
  const [rows, principal, admins] = await Promise.all([
    getIds(kv, ALL_KEY).then((ids) => loadRows(kv, ids.slice(0, LIST_SHOWN))),
    principalUserId(kv),
    listAdmins(kv),
  ]);
  const now = new Date().toISOString();
  return {
    has_principal: principal !== null,
    is_principal: principal === userId,
    data: await Promise.all(
      rows.map(async (row) => {
        const visible = !row.hidden || principal === userId;
        const [student, subject] = visible
          ? await Promise.all([getStudent(kv, row.student_id), getSubject(kv, row.subject_id)])
          : [null, null];
        return {
          id: row.id,
          opened_at: row.opened_at,
          opened_by: admins.find((a) => a.user_id === row.opened_by)?.display_name ?? '',
          student_name: student?.name ?? null,
          subject_name: subject?.name ?? null,
          reason: visible ? row.reason : null,
          hidden: row.hidden,
          readable: row.opened_by === userId && principal === userId && row.ends_at > now,
        };
      }),
    ),
  };
}

export type ChatOpening = { at: string; reason: string };

/** What the family and the teacher see in the chat. */
export async function openingsOfChat(kv: KVNamespace, threadId: string): Promise<ChatOpening[]> {
  const rows = await loadRows(kv, await getIds(kv, threadKey(threadId)));
  return rows.filter((r) => !r.hidden).map((r) => ({ at: r.opened_at, reason: r.reason }));
}

/** For "My data": every opening of this child's chats, newest first. */
export async function openingsOfStudent(kv: KVNamespace, studentId: string) {
  const threads = await studentThreads(kv, studentId);
  const rows = await Promise.all(
    threads.map(async (thread) => {
      const openings = await openingsOfChat(kv, thread.id);
      const subject = openings.length > 0 ? await getSubject(kv, thread.subject_id) : null;
      return openings.map((o) => ({ ...o, subject_name: subject?.name ?? '' }));
    }),
  );
  return rows.flat().sort((a, b) => b.at.localeCompare(a.at));
}

/** Kept as long as cases, also after a child's records are erased: they show how chats were used. */
export async function purgeChatAccess(kv: KVNamespace, cutoff: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(3)) return { deleted: 0, complete: false };
  const expired = await collectExpired<ChatAccess>(
    kv,
    (await getIds(kv, ALL_KEY)).reverse(),
    itemKey,
    (row) => row.opened_at,
    cutoff,
    budget,
  );
  for (const row of expired.rows) {
    await withKeyLock(threadKey(row.thread_id), () => dropFromIndex(kv, threadKey(row.thread_id), [row.id]));
    await kv.delete(itemKey(row.id));
  }
  if (expired.ids.length > 0) await withKeyLock(ALL_KEY, () => dropFromIndex(kv, ALL_KEY, expired.ids));
  return { deleted: expired.rows.length, complete: expired.complete };
}
