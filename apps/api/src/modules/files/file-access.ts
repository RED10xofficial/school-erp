/** F47 — a file can be opened by whoever can read the message it belongs to, now. */
import { activeChildOf } from '../announcements/active-child';
import { getAdminAnnouncement, listVisibleAdminAnnouncementsForTeacher } from '../announcements/admin-announce-store';
import { listTeacherAnnouncements } from '../announcements/announce-store';
import { listParentInbox } from '../announcements/parent-inbox';
import { authorizeThreadRead, getChatMessage, getChatThread } from '../chat/chat-store';
import { mayOpenDocument } from '../documents/document-store';
import { isInHandbook } from '../documents/handbook-store';
import { mayOpenWork } from '../homework/hand-in';
import { childHomework, teacherHomeworkFiles } from '../homework/homework-store';
import { mayOpenMaterial } from '../homework/material-store';
import { mayOpenPersonPhoto } from '../pickup/collector-store';
import { findTeacherByUserId } from '../roster/roster-store';
import { mayOpenCertificate } from '../leave/leave-store';
import { officeCase } from '../safety/case-store';
import { hasOpenedChat } from '../safety/chat-access-store';
import type { FileRecord, FileRef } from './file-store';

export type Reader = {
  userId: string;
  isAdmin: boolean;
  activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
  activeStudentId: string | null;
};

type WithFiles = { files?: FileRef[] };

export async function mayOpenFile(kv: KVNamespace, who: Reader, file: FileRecord): Promise<boolean> {
  const { owner } = file;
  if (!owner) return false;
  const has = (row: WithFiles | null | undefined) => !!row?.files?.some((f) => f.id === file.id);

  // A chat message that was deleted takes its files with it, before the nightly job has run.
  if (owner.kind === 'chat') {
    if (!has(await getChatMessage(kv, owner.message_id))) return false;
    if (who.isAdmin && (await hasOpenedChat(kv, who.userId, owner.thread_id))) return true;
    const thread = await getChatThread(kv, owner.thread_id);
    return !!thread && (await authorizeThreadRead(kv, { ...who, thread })).ok;
  }

  if (owner.kind === 'pickup_person') return mayOpenPersonPhoto(kv, who, owner.id, file.id);
  if (owner.kind === 'document') return mayOpenDocument(kv, who, owner, file.id);
  if (owner.kind === 'handbook') return isInHandbook(kv, file.id);
  if (owner.kind === 'homework_work') return mayOpenWork(kv, who, owner, file.id);
  if (owner.kind === 'material') {
    const child = who.activeMode === 'LinkedContact' ? await activeChildOf(kv, who.userId, who.activeStudentId) : null;
    return mayOpenMaterial(kv, who, child, owner, file.id);
  }
  if (owner.kind === 'leave') return mayOpenCertificate(kv, who, owner.id, file.id);

  if (who.isAdmin) {
    if (owner.kind === 'office_announcement' && has(await getAdminAnnouncement(kv, owner.id))) return true;
    if (owner.kind === 'case') return !!(await officeCase(kv, who.userId, owner.id))?.report?.messages.some(has);
  }
  if (owner.kind === 'case') return false;

  if (who.activeMode === 'Teacher') {
    if (owner.kind === 'homework') return has({ files: await teacherHomeworkFiles(kv, who.userId, owner.id) });
    if (owner.kind === 'class_announcement') {
      const own = await listTeacherAnnouncements(kv, who.userId);
      return own.ok && own.data.some(has);
    }
    const teacher = await findTeacherByUserId(kv, who.userId);
    return !!teacher && (await listVisibleAdminAnnouncementsForTeacher(kv, teacher.id)).some(has);
  }

  if (who.activeMode !== 'LinkedContact') return false;
  const studentId = await activeChildOf(kv, who.userId, who.activeStudentId);
  if (!studentId) return false;
  const list =
    owner.kind === 'homework'
      ? await childHomework(kv, who.userId, studentId).then((r) => (r.ok ? r.data : []))
      : await listParentInbox(kv, who.userId, studentId).then((r) => (r.ok ? r.items : []));
  return list.some(has);
}
