/**
 * F59 — a family sends photos or a PDF of finished homework, and the subject teacher writes back.
 * Only the child's guardians and the teacher who has the class and subject now can open the files;
 * they are deleted 30 days after the homework was due.
 */
import { withKeyLock } from '../../lib/key-lock';
import { schoolNow, todayIst } from '../fees/fees-store';
import { claimFiles, takeFiles } from '../files/file-store';
import { linkedContactStudentView } from '../roster/roster-store';
import { deleteWork, readComment, readWork, saveComment, saveWork } from './follow-up-store';
import { childHomework, markHomework, ownHomework, teachesHomeworkOf, workDeleteOn } from './homework-store';

const fail = <C extends string>(code: C): { ok: false; code: C } => ({ ok: false, code });
const lock = (studentId: string, homeworkId: string) => `homework:work:${studentId}:${homeworkId}`;

/** `fileIds` is every file it should have from now on. Either guardian; it counts as done. */
export async function handInHomework(kv: KVNamespace, userId: string, studentId: string, homeworkId: string, fileIds: string[]) {
  return withKeyLock(lock(studentId, homeworkId), async () => {
    const list = await childHomework(kv, userId, studentId);
    if (!list.ok) return list;
    const item = list.data.find((h) => h.id === homeworkId);
    if (!item) return fail('NOT_FOUND');
    if (!item.can_hand_in) return fail('CLOSED');
    const before = await readWork(kv, studentId, homeworkId);
    const files = await takeFiles(kv, userId, fileIds, before?.files);
    if (!files?.length) return fail('BAD_FILES');
    const work = { files, sent_at: schoolNow().toISOString(), delete_on: workDeleteOn(item.due_on) };
    await saveWork(kv, studentId, homeworkId, work, before);
    // The files left out were deleted above, so only the new ones are claimed here.
    await claimFiles(kv, files.filter((f) => !before?.files.some((b) => b.id === f.id)), {
      kind: 'homework_work',
      id: homeworkId,
      student_id: studentId,
    });
    return item.status === 'done' ? { ok: true as const } : markHomework(kv, userId, studentId, homeworkId, 'done');
  });
}

/** Deletes the files, also after the teacher has written about them. */
export async function takeBackHomework(kv: KVNamespace, userId: string, studentId: string, homeworkId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  return withKeyLock(lock(studentId, homeworkId), async () =>
    (await deleteWork(kv, studentId, homeworkId)) ? { ok: true as const } : fail('NOT_FOUND'),
  );
}

type Place = { assignmentId: string; homeworkId: string; studentId: string };

/**
 * `sentAt` is the work the teacher looked at: a comment must not land on work sent in the meantime.
 * `tell` is true for the first comment on it, so that correcting a word does not alert again.
 */
export async function commentOnWork(kv: KVNamespace, userId: string, place: Place, sentAt: string, text: string) {
  const { assignmentId, homeworkId, studentId } = place;
  const found = await ownHomework(kv, userId, assignmentId, homeworkId);
  if (!found.ok) return found;
  if (!found.students.some((s) => s.id === studentId)) return fail('BAD_CHILD');
  return withKeyLock(lock(studentId, homeworkId), async () => {
    const [work, before] = await Promise.all([
      readWork(kv, studentId, homeworkId),
      readComment(kv, studentId, homeworkId),
    ]);
    if (!work || work.sent_at !== sentAt) return fail('CHANGED');
    await saveComment(kv, studentId, homeworkId, { text, about: sentAt }, work.delete_on);
    return { ok: true as const, tell: Boolean(text) && before?.about !== sentAt };
  });
}

export async function mayOpenWork(
  kv: KVNamespace,
  who: { userId: string; activeMode: string | null },
  owner: { id: string; student_id: string },
  fileId: string,
): Promise<boolean> {
  const work = await readWork(kv, owner.student_id, owner.id);
  // Not after the last day, also before the nightly job has deleted them.
  if (!work || work.delete_on < todayIst() || !work.files.some((f) => f.id === fileId)) return false;
  if (who.activeMode === 'LinkedContact') return (await linkedContactStudentView(kv, who.userId, owner.student_id)).ok;
  return who.activeMode === 'Teacher' && teachesHomeworkOf(kv, who.userId, owner.id, owner.student_id);
}
