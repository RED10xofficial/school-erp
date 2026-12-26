/**
 * F47 — files added to announcements, homework and chat. The bytes are in R2, one record per file
 * in KV. A file belongs to one message: whoever can read that message can open it, nobody else, and
 * it is deleted with it.
 */
import type { Env } from '../../env';
import { todayIst } from '../fees/fees-store';
import type { OpBudget } from '../retention/expire';
import { cleanFile, FILE_TYPES, type FileType } from './file-clean';

/** What a message keeps about its files. */
export type FileRef = { id: string; name: string; type: FileType; size: number };

export type FileOwner =
  | { kind: 'chat'; thread_id: string; message_id: string }
  /** F57 — a child's document: `id` is the request it answers. */
  | { kind: 'document'; id: string; student_id: string }
  /** F59 — homework a child handed in: `id` is the homework. */
  | { kind: 'homework_work'; id: string; student_id: string }
  /** F59 — study material of one class and subject. */
  | { kind: 'material'; id: string; division_id: string; subject_id: string }
  | {
      kind: 'class_announcement' | 'office_announcement' | 'homework' | 'case' | 'leave' | 'pickup_person' | 'handbook';
      id: string;
    };

export type FileRecord = FileRef & { uploaded_by: string; uploaded_at: string; owner: FileOwner | null };

export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 5;
const MAX_PER_DAY = 100;
const NAME_MAX = 80;
const DAY_MS = 24 * 60 * 60 * 1000;

const recordKey = (id: string) => `file:item:${id}`;
const objectKey = (id: string) => `files/${id}`;
/** Files to delete, soonest first: `file:drop:<time>:<id>` holds the ids. */
const DROP = 'file:drop:';
const dropKey = (at: string, id: string) => `${DROP}${at}:${id}`;
/** A file that was chosen but never sent goes after a day. */
const unsentKey = (row: Pick<FileRecord, 'id' | 'uploaded_at'>) =>
  dropKey(new Date(Date.parse(row.uploaded_at) + DAY_MS).toISOString(), row.id);

const newId = () => `file_${crypto.randomUUID().replaceAll('-', '')}`;

export async function getFileRecord(kv: KVNamespace, id: string): Promise<FileRecord | null> {
  const raw = await kv.get(recordKey(id));
  return raw ? (JSON.parse(raw) as FileRecord) : null;
}

/** Nothing that can hide the real ending or break a file name; the ending always matches the type. */
function safeName(name: string, type: FileType): string {
  const plain = name
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/[^\p{L}\p{M}\p{N} ()._-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${[...plain].slice(0, NAME_MAX).join('') || 'file'}.${FILE_TYPES[type]}`;
}

type SaveFailure = 'BAD_FILE' | 'TOO_MANY_FILES';

export async function saveFile(
  env: Env,
  userId: string,
  input: { name: string; bytes: Uint8Array },
): Promise<{ ok: true; file: FileRef } | { ok: false; code: SaveFailure }> {
  const clean = cleanFile(input.bytes);
  if (!clean) return { ok: false, code: 'BAD_FILE' };
  const countKey = `file:count:${userId}:${todayIst()}`;
  const count = Number((await env.KV.get(countKey)) ?? 0);
  if (count >= MAX_PER_DAY) return { ok: false, code: 'TOO_MANY_FILES' };
  await env.KV.put(countKey, String(count + 1), { expirationTtl: 2 * 24 * 60 * 60 });

  const file: FileRef = {
    id: newId(),
    name: safeName(input.name, clean.type),
    type: clean.type,
    size: clean.bytes.length,
  };
  const row: FileRecord = { ...file, uploaded_by: userId, uploaded_at: new Date().toISOString(), owner: null };
  // The note to delete it comes first, so a stopped upload leaves nothing behind.
  await env.KV.put(unsentKey(row), JSON.stringify([row.id]));
  await env.R2.put(objectKey(row.id), clean.bytes);
  await env.KV.put(recordKey(row.id), JSON.stringify(row));
  return { ok: true, file };
}

export const readFile = (env: Env, id: string) => env.R2.get(objectKey(id));

/**
 * The files named by a client, for a message of this user: files they uploaded and have not used,
 * and any the message already has (`kept`). Null when one of them is something else.
 */
export async function takeFiles(
  kv: KVNamespace,
  userId: string,
  value: unknown,
  kept: FileRef[] = [],
): Promise<FileRef[] | null> {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_FILES || !value.every((id) => typeof id === 'string')) return null;
  const files = await Promise.all(
    [...new Set(value as string[])].map(async (id): Promise<FileRef | null> => {
      const own = kept.find((file) => file.id === id);
      if (own) return own;
      const row = await getFileRecord(kv, id);
      if (!row || row.uploaded_by !== userId || row.owner) return null;
      return { id: row.id, name: row.name, type: row.type, size: row.size };
    }),
  );
  return files.every((file) => file !== null) ? (files as FileRef[]) : null;
}

/** Call after the message is stored. `before` are the files it had: the ones left out are deleted. */
export async function claimFiles(
  kv: KVNamespace,
  files: FileRef[],
  owner: FileOwner,
  before: FileRef[] = [],
): Promise<void> {
  await Promise.all(
    files
      .filter((file) => !before.some((b) => b.id === file.id))
      .map(async (file) => {
        const row = await getFileRecord(kv, file.id);
        if (!row) return;
        await kv.put(recordKey(row.id), JSON.stringify({ ...row, owner }));
        await kv.delete(unsentKey(row));
      }),
  );
  await dropFiles(kv, before.filter((b) => !files.some((file) => file.id === b.id)));
}

/**
 * The message is gone, so nobody can open its files any more; the nightly job deletes them. One
 * write, whatever the number of files, so that deleting messages stays cheap.
 */
export async function dropFiles(kv: KVNamespace, files: Pick<FileRef, 'id'>[] | undefined): Promise<void> {
  if (!files?.length) return;
  await kv.put(dropKey(new Date().toISOString(), files[0]!.id), JSON.stringify(files.map((file) => file.id)));
}

/**
 * F49 — a file with a last day, whatever happens to its message: the nightly job deletes it after
 * `until` (a date in India). `before` is the day planned earlier, if any.
 */
export async function planFileDeletion(
  kv: KVNamespace,
  id: string,
  until: string | null,
  before: string | null = null,
): Promise<void> {
  if (until === before) return;
  const key = (date: string) => dropKey(new Date(`${date}T23:59:59+05:30`).toISOString(), id);
  if (until) await kv.put(key(until), JSON.stringify([id]));
  if (before) await kv.delete(key(before));
}

/** Copies for a report (F46): the chat may be deleted before the school has answered. */
export async function copyFiles(env: Env, files: FileRef[], owner: FileOwner): Promise<FileRef[]> {
  const copies = await Promise.all(
    files.map(async (file): Promise<FileRef | null> => {
      const [row, object] = await Promise.all([getFileRecord(env.KV, file.id), readFile(env, file.id)]);
      if (!row || !object) return null;
      const copy: FileRecord = { ...row, id: newId(), owner };
      await env.R2.put(objectKey(copy.id), await object.arrayBuffer());
      await env.KV.put(recordKey(copy.id), JSON.stringify(copy));
      return { ...file, id: copy.id };
    }),
  );
  return copies.filter((file): file is FileRef => file !== null);
}

/** Deletes files whose message is gone and files that were never sent. Part of the nightly job. */
export async function sweepFiles(env: Env, now: Date, budget: OpBudget): Promise<number> {
  const until = now.toISOString();
  let deleted = 0;
  while (budget.take(1)) {
    // Deleted keys are gone from the next page, so it always starts from the first.
    const { keys } = await env.KV.list({ prefix: DROP, limit: 100 });
    const due = keys.filter(({ name }) => name.slice(DROP.length, DROP.length + until.length) <= until);
    if (due.length === 0) return deleted;
    for (const { name } of due) {
      if (!budget.take(3 + MAX_FILES)) return deleted;
      const raw = await env.KV.get(name);
      const ids = raw ? (JSON.parse(raw) as string[]) : [];
      if (ids.length > 0) await env.R2.delete(ids.map(objectKey));
      await Promise.all(ids.map((id) => env.KV.delete(recordKey(id))));
      await env.KV.delete(name);
      deleted += ids.length;
    }
    // KV lists can lag behind; the rest waits for the next run instead of being counted twice.
    if (due.length < 100) return deleted;
  }
  return deleted;
}
