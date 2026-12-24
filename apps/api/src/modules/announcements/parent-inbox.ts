import { getStudent } from '../roster/roster-store';
import { byPinThenNewest, isPinned, listVisibleAdminAnnouncements } from './admin-announce-store';
import { listLinkedContactAnnouncements, toAnnouncementSummary } from './announce-store';

export type ParentInboxItem = ReturnType<typeof toAnnouncementSummary> & {
  /** F38 — only office notices can be pinned, confirmed or counted as opened. */
  from_office: boolean;
  pinned: boolean;
  needs_ack: boolean;
};

type LinkedListResult = Awaited<ReturnType<typeof listLinkedContactAnnouncements>>;

/**
 * F21 — everything a parent sees for the active child: the class's teacher announcements
 * (including F20 Marks posts) plus school/class/division/student admin announcements,
 * pinned first (F38), then newest first. The inbox (AC1–AC3) and the home teaser (AC4) both read this list,
 * so they always agree on what is newest and on each item's type.
 */
export async function listParentInbox(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string,
): Promise<
  | { ok: true; student: Extract<LinkedListResult, { ok: true }>['student']; items: ParentInboxItem[] }
  | Extract<LinkedListResult, { ok: false }>
> {
  const result = await listLinkedContactAnnouncements(kv, userId, activeStudentId);
  if (!result.ok) return result;

  const student = await getStudent(kv, activeStudentId);
  const adminRows = student
    ? await listVisibleAdminAnnouncements(kv, {
        id: student.id,
        class_id: student.class_id,
        division_id: student.division_id,
      })
    : [];

  const teacherItems: ParentInboxItem[] = result.data.map((row) => ({
    ...toAnnouncementSummary(row),
    from_office: false,
    pinned: false,
    needs_ack: false,
  }));
  const adminItems: ParentInboxItem[] = adminRows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    published_at: row.published_at,
    scope: 'class_division' as const,
    class_id: student?.class_id ?? '',
    division_id: student?.division_id ?? '',
    author_display_name: row.author_display_name,
    announcement_type: 'general' as const,
    from_office: true,
    pinned: isPinned(row),
    needs_ack: row.needs_ack ?? false,
  }));

  const items = [...teacherItems, ...adminItems].sort(byPinThenNewest);
  return { ok: true, student: result.student, items };
}
