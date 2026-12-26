/**
 * F52 — homework a child did not do, as the teacher saw it, and the family's note about one.
 * F59 — the work a family handed in, and the teacher's comment on it.
 *
 * One key for each, so teachers and guardians writing at the same time never overwrite each other.
 * KV deletes marks and notes itself after 60 days, and work and comments after their last day.
 */
import { dropFiles, planFileDeletion, type FileRef } from '../files/file-store';
import type { ErasedPart, OpBudget } from '../retention/expire';

const DAY_S = 24 * 60 * 60;
const TTL_S = 60 * DAY_S;

export type Work = { files: FileRef[]; sent_at: string; /** The last day it can be opened. */ delete_on: string };
/** `about` is the `sent_at` of the work it was written for: work sent again is new to the teacher. */
export type Comment = { text: string; about: string };

type Kind = 'missed' | 'note' | 'work' | 'comment';
/** The time the work was sent, also with a comment, so that one list shows what has no comment yet. */
type Meta = { sent_at: string };
const childKeys = (studentId: string) => `homework:follow:${studentId}:`;
const key = (studentId: string, homeworkId: string, kind: Kind) => `${childKeys(studentId)}${homeworkId}:${kind}`;

async function keysOf(kv: KVNamespace, studentId: string): Promise<{ homeworkId: string; kind: Kind; meta?: Meta }[]> {
  const prefix = childKeys(studentId);
  const out: { homeworkId: string; kind: Kind; meta?: Meta }[] = [];
  let cursor: string | undefined;
  do {
    const page: KVNamespaceListResult<Meta> = await kv.list<Meta>({ prefix, cursor });
    for (const { name, metadata } of page.keys) {
      const [homeworkId, kind] = name.slice(prefix.length).split(':') as [string, Kind];
      out.push({ homeworkId, kind, meta: metadata });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/** The homework of this child that was missing, that the family wrote about or handed in. */
export async function followUpsOf(kv: KVNamespace, studentId: string) {
  const keys = await keysOf(kv, studentId);
  const ids = (kind: Kind) => new Set(keys.filter((k) => k.kind === kind).map((k) => k.homeworkId));
  const commentAbout = new Map(keys.filter((k) => k.kind === 'comment').map((k) => [k.homeworkId, k.meta?.sent_at]));
  return {
    missed: ids('missed'),
    notes: ids('note'),
    work: ids('work'),
    comments: ids('comment'),
    /** Handed in, and the teacher has not written about it since. */
    uncommented: new Set(
      keys
        .filter((k) => k.kind === 'work' && (!commentAbout.has(k.homeworkId) || commentAbout.get(k.homeworkId) !== k.meta?.sent_at))
        .map((k) => k.homeworkId),
    ),
  };
}

export async function saveMissed(kv: KVNamespace, studentId: string, homeworkId: string, missed: boolean) {
  const name = key(studentId, homeworkId, 'missed');
  if (missed) await kv.put(name, '1', { expirationTtl: TTL_S });
  else await kv.delete(name);
}

async function read<T>(kv: KVNamespace, name: string): Promise<T | null> {
  const raw = await kv.get(name);
  return raw ? (JSON.parse(raw) as T) : null;
}

export const readNote = (kv: KVNamespace, studentId: string, homeworkId: string) =>
  read<{ text: string }>(kv, key(studentId, homeworkId, 'note'));

/** Empty text removes the note. */
export async function saveNote(kv: KVNamespace, studentId: string, homeworkId: string, text: string) {
  const name = key(studentId, homeworkId, 'note');
  if (text) await kv.put(name, JSON.stringify({ text }), { expirationTtl: TTL_S });
  else await kv.delete(name);
}

// --- Work handed in (F59) ---

export const readWork = (kv: KVNamespace, studentId: string, homeworkId: string) =>
  read<Work>(kv, key(studentId, homeworkId, 'work'));
export const readComment = (kv: KVNamespace, studentId: string, homeworkId: string) =>
  read<Comment>(kv, key(studentId, homeworkId, 'comment'));

/** The record goes a day after its files. */
const expiration = (deleteOn: string) => Math.floor(Date.parse(`${deleteOn}T23:59:59+05:30`) / 1000) + DAY_S;

/** Saves the work with the plan to delete each file; files left out are deleted. */
export async function saveWork(
  kv: KVNamespace,
  studentId: string,
  homeworkId: string,
  work: Work,
  before: Work | null,
): Promise<void> {
  const had = (list: FileRef[] | undefined, id: string) => !!list?.some((f) => f.id === id);
  const gone = (before?.files ?? []).filter((f) => !had(work.files, f.id));
  // The plan first, so that a stopped save never leaves a file without a last day.
  await Promise.all(
    work.files.map((f) => planFileDeletion(kv, f.id, work.delete_on, had(before?.files, f.id) ? before!.delete_on : null)),
  );
  await kv.put(key(studentId, homeworkId, 'work'), JSON.stringify(work), {
    expiration: expiration(work.delete_on),
    metadata: { sent_at: work.sent_at } satisfies Meta,
  });
  await dropFiles(kv, gone);
  await Promise.all(gone.map((f) => planFileDeletion(kv, f.id, null, before!.delete_on)));
}

/** The comment goes too: it is about work that nobody can open any more. */
export async function deleteWork(kv: KVNamespace, studentId: string, homeworkId: string): Promise<boolean> {
  const work = await readWork(kv, studentId, homeworkId);
  if (!work) return false;
  await dropFiles(kv, work.files);
  await Promise.all(work.files.map((f) => planFileDeletion(kv, f.id, null, work.delete_on)));
  await kv.delete(key(studentId, homeworkId, 'work'));
  await kv.delete(key(studentId, homeworkId, 'comment'));
  return true;
}

/** Empty text removes the comment. */
export async function saveComment(kv: KVNamespace, studentId: string, homeworkId: string, comment: Comment, deleteOn: string) {
  const name = key(studentId, homeworkId, 'comment');
  if (!comment.text) return kv.delete(name);
  await kv.put(name, JSON.stringify(comment), {
    expiration: expiration(deleteOn),
    metadata: { sent_at: comment.about } satisfies Meta,
  });
}

/** The homework is due on another day, so work and comment have another last day. */
export async function moveWork(kv: KVNamespace, studentId: string, homeworkId: string, deleteOn: string): Promise<void> {
  const [work, comment] = await Promise.all([
    readWork(kv, studentId, homeworkId),
    readComment(kv, studentId, homeworkId),
  ]);
  if (work) await saveWork(kv, studentId, homeworkId, { ...work, delete_on: deleteOn }, work);
  if (comment) await saveComment(kv, studentId, homeworkId, comment, deleteOn);
}

/** F31. */
export async function deleteFollowUps(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  let deleted = 0;
  for (const { homeworkId, kind } of await keysOf(kv, studentId)) {
    if (!budget.take(kind === 'work' ? 8 : 1)) return { deleted, complete: false };
    if (kind === 'work') await deleteWork(kv, studentId, homeworkId);
    else await kv.delete(key(studentId, homeworkId, kind));
    deleted += 1;
  }
  return { deleted, complete: true };
}
