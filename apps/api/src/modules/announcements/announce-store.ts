import { claimFiles, dropFiles, takeFiles, type FileRef } from '../files/file-store';
import { collectExpired, dropFromIndex, type OpBudget } from '../retention/expire';
import { istDate, placementPeriods } from '../roster/placements';
import {
  findClassTeacherForTeacher,
  findTeacherByUserId,
  getStudent,
  getTeacher,
  linkedContactStudentView,
  listStudentsInDivision,
  type StudentLinkRecord,
  type StudentRecord,
} from '../roster/roster-store';

export type AnnouncementRecord = {
  id: string;
  author_user_id: string;
  author_display_name: string;
  scope: 'class_division';
  class_id: string;
  division_id: string;
  title: string;
  body: string;
  published_at: string;
  /** F20/F21 — Marks inbox filter; omitted = general */
  announcement_type?: 'general' | 'marks';
  /** F47 */
  files?: FileRef[];
};

const P = {
  item: 'announce:item:',
  classList: 'announce:list:',
};

const TITLE_MAX = 200;
const BODY_MAX = 8000;

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

function classListKey(classId: string, divisionId: string) {
  return `${P.classList}${classId}:${divisionId}`;
}

async function appendClassAnnouncement(
  kv: KVNamespace,
  classId: string,
  divisionId: string,
  announcementId: string,
): Promise<void> {
  const key = classListKey(classId, divisionId);
  const ids = (await getJson<string[]>(kv, key)) ?? [];
  ids.unshift(announcementId);
  await putJson(kv, key, ids);
}

function studentInClassDivision(student: StudentRecord, classId: string, divisionId: string) {
  return student.class_id === classId && student.division_id === divisionId;
}

const ROSTER_LINK = 'roster:link:';
const ROSTER_STUDENT_LINKS = 'roster:student_links:';

async function linksForStudent(kv: KVNamespace, studentId: string): Promise<StudentLinkRecord[]> {
  const ids = (await getJson<string[]>(kv, `${ROSTER_STUDENT_LINKS}${studentId}`)) ?? [];
  const out: StudentLinkRecord[] = [];
  for (const lid of ids) {
    const link = await getJson<StudentLinkRecord>(kv, `${ROSTER_LINK}${lid}`);
    if (link) out.push(link);
  }
  return out;
}

/** Count unique LinkedContacts deliverable vs skipped (frozen/revoked/restricted). */
export async function deliveryCountsForStudents(
  kv: KVNamespace,
  students: StudentRecord[],
): Promise<{ delivered: number; skipped: number }> {
  let delivered = 0;
  let skipped = 0;
  const seenContacts = new Set<string>();

  const linksByStudent = await Promise.all(students.map((s) => linksForStudent(kv, s.id)));
  for (const [index, student] of students.entries()) {
    for (const link of linksByStudent[index]!) {
      if (link.status === 'revoked') continue;
      if (seenContacts.has(link.linked_contact_id)) continue;
      seenContacts.add(link.linked_contact_id);
      if (student.frozen || link.status === 'frozen' || link.is_restricted) skipped += 1;
      else delivered += 1;
    }
  }
  return { delivered, skipped };
}

async function deliveryCounts(
  kv: KVNamespace,
  classId: string,
  divisionId: string,
): Promise<{ delivered: number; skipped: number }> {
  const students = await listStudentsInDivision(kv, divisionId);
  return deliveryCountsForStudents(
    kv,
    students.filter((s) => studentInClassDivision(s, classId, divisionId)),
  );
}

export function toAnnouncementSummary(row: AnnouncementRecord) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    published_at: row.published_at,
    scope: row.scope,
    class_id: row.class_id,
    division_id: row.division_id,
    author_display_name: row.author_display_name,
    announcement_type: row.announcement_type ?? 'general',
    files: row.files ?? [],
  };
}

/** F20 AC5 — ad-hoc marks publish surfaces in parent Marks inbox (F21). */
export async function createMarksAdHocAnnouncement(
  kv: KVNamespace,
  input: { userId: string; classId: string; divisionId: string; subjectName: string },
): Promise<AnnouncementRecord> {
  const teacher = await findTeacherByUserId(kv, input.userId);
  const teacherRow = teacher ? await getTeacher(kv, teacher.id) : null;
  const published_at = new Date().toISOString();
  const row: AnnouncementRecord = {
    id: `ann_${crypto.randomUUID().slice(0, 12)}`,
    author_user_id: input.userId,
    author_display_name: teacherRow?.display_name ?? teacher?.display_name ?? 'Teacher',
    scope: 'class_division',
    class_id: input.classId,
    division_id: input.divisionId,
    title: `Marks published — ${input.subjectName}`,
    body: `Ad-hoc marks for ${input.subjectName} are now available.`,
    published_at,
    announcement_type: 'marks',
  };
  await putJson(kv, `${P.item}${row.id}`, row);
  await appendClassAnnouncement(kv, row.class_id, row.division_id, row.id);
  return row;
}

export async function createTeacherAnnouncement(
  kv: KVNamespace,
  input: { userId: string; title: string; body: string; file_ids?: unknown },
): Promise<
  | {
      ok: true;
      announcement: AnnouncementRecord;
      delivered_count: number;
      skipped_count: number;
    }
  | { ok: false; code: 'NOT_TEACHER' | 'NOT_CLASS_TEACHER' | 'UNPROCESSABLE' | 'WRONG_MODE' | 'BAD_FILES' }
> {
  const teacher = await findTeacherByUserId(kv, input.userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };

  const assignment = await findClassTeacherForTeacher(kv, teacher.id);
  if (!assignment) return { ok: false, code: 'NOT_CLASS_TEACHER' };

  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || !body) return { ok: false, code: 'UNPROCESSABLE' };
  if (title.length > TITLE_MAX || body.length > BODY_MAX) {
    return { ok: false, code: 'UNPROCESSABLE' };
  }

  const files = await takeFiles(kv, input.userId, input.file_ids);
  if (!files) return { ok: false, code: 'BAD_FILES' };

  const teacherRow = await getTeacher(kv, teacher.id);
  const published_at = new Date().toISOString();
  const row: AnnouncementRecord = {
    id: `ann_${crypto.randomUUID().slice(0, 12)}`,
    author_user_id: input.userId,
    author_display_name: teacherRow?.display_name ?? teacher.display_name,
    scope: 'class_division',
    class_id: assignment.class_id,
    division_id: assignment.division_id,
    title,
    body,
    published_at,
    files,
  };

  await putJson(kv, `${P.item}${row.id}`, row);
  await appendClassAnnouncement(kv, row.class_id, row.division_id, row.id);
  await claimFiles(kv, files, { kind: 'class_announcement', id: row.id });

  const counts = await deliveryCounts(kv, row.class_id, row.division_id);

  return {
    ok: true,
    announcement: row,
    delivered_count: counts.delivered,
    skipped_count: counts.skipped,
  };
}

export async function listTeacherAnnouncements(
  kv: KVNamespace,
  userId: string,
): Promise<
  | { ok: true; class_id: string; division_id: string; data: AnnouncementRecord[] }
  | { ok: false; code: 'NOT_CLASS_TEACHER' | 'NOT_TEACHER' }
> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };
  const assignment = await findClassTeacherForTeacher(kv, teacher.id);
  if (!assignment) return { ok: false, code: 'NOT_CLASS_TEACHER' };

  const ids = (await getJson<string[]>(kv, classListKey(assignment.class_id, assignment.division_id))) ?? [];
  const data: AnnouncementRecord[] = [];
  for (const id of ids) {
    const row = await getJson<AnnouncementRecord>(kv, `${P.item}${id}`);
    if (row) data.push(row);
  }
  return {
    ok: true,
    class_id: assignment.class_id,
    division_id: assignment.division_id,
    data,
  };
}

export async function listLinkedContactAnnouncements(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null | undefined,
): Promise<
  | {
      ok: true;
      student: {
        student_id: string;
        display_name: string;
        class_name: string;
        division_name: string;
      };
      data: AnnouncementRecord[];
    }
  | { ok: false; code: 'NOT_SET' | 'FROZEN' | 'NOT_LINKED' | 'NOT_FOUND' }
> {
  if (!activeStudentId) return { ok: false, code: 'NOT_SET' };

  const view = await linkedContactStudentView(kv, userId, activeStudentId);
  if (!view.ok) {
    if (view.code === 'FROZEN') return { ok: false, code: 'FROZEN' };
    if (view.code === 'NOT_FOUND') return { ok: false, code: 'NOT_FOUND' };
    return { ok: false, code: 'NOT_LINKED' };
  }

  const student = await getStudent(kv, activeStudentId);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  // F41: from every class only what was sent while the child was in it.
  const lists = await Promise.all(
    placementPeriods(student).map(async ({ class_id, division_id, covers }) => {
      const ids = (await getJson<string[]>(kv, classListKey(class_id, division_id))) ?? [];
      const rows = await Promise.all(ids.map((id) => getJson<AnnouncementRecord>(kv, `${P.item}${id}`)));
      return rows.filter((row): row is AnnouncementRecord => row != null && covers(istDate(row.published_at)));
    }),
  );
  const data = lists.reverse().flat();

  return {
    ok: true,
    student: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name,
    },
    data,
  };
}

export type AnnouncementTypeFilter = 'all' | 'general' | 'marks';

export const INBOX_QUERY_MAX = 100;
export const INBOX_PAGE_DEFAULT = 20;
export const INBOX_PAGE_MAX = 50;

type InboxItem = {
  title: string;
  body: string;
  author_display_name: string;
  published_at: string;
  announcement_type: 'general' | 'marks';
};

/** F21 AC2/AC3 — keyword search (title, body, author; case-insensitive) and type filter. */
export function filterInbox<T extends InboxItem>(
  items: T[],
  opts: { q?: string; type?: AnnouncementTypeFilter },
): T[] {
  const q = opts.q?.trim().toLocaleLowerCase() ?? '';
  const type = opts.type ?? 'all';
  return items.filter((item) => {
    if (type !== 'all' && item.announcement_type !== type) return false;
    if (!q) return true;
    return `${item.title}\n${item.body}\n${item.author_display_name}`.toLocaleLowerCase().includes(q);
  });
}

export function decodeInboxCursor(cursor: string | undefined): number | null {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(atob(cursor)) as { o?: unknown };
    return typeof parsed.o === 'number' && Number.isInteger(parsed.o) && parsed.o >= 0 ? parsed.o : null;
  } catch {
    return null;
  }
}

/** F21 AC1 — newest-first page with an opaque offset cursor. */
export function pageInbox<T>(items: T[], offset: number, limit: number) {
  const data = items.slice(offset, offset + limit);
  const next = offset + limit;
  return { data, next_cursor: next < items.length ? btoa(JSON.stringify({ o: next })) : null };
}

/** F29 — deletes class announcements published before the cutoff. */
export async function purgeClassAnnouncements(
  kv: KVNamespace,
  cutoff: string,
  budget: OpBudget,
): Promise<{ deleted: number; complete: boolean }> {
  let deleted = 0;
  let cursor: string | undefined;
  do {
    if (!budget.take(1)) return { deleted, complete: false };
    const page = await kv.list({ prefix: P.classList, cursor });
    for (const { name: key } of page.keys) {
      if (!budget.take(3)) return { deleted, complete: false };
      const expired = await collectExpired<AnnouncementRecord>(
        kv,
        ((await getJson<string[]>(kv, key)) ?? []).reverse(),
        (id) => `${P.item}${id}`,
        (row) => row.published_at,
        cutoff,
        budget,
      );
      for (const row of expired.rows) {
        await kv.delete(`${P.item}${row.id}`);
        await dropFiles(kv, row.files);
      }
      if (expired.ids.length > 0) await dropFromIndex(kv, key, expired.ids);
      deleted += expired.rows.length;
      if (!expired.complete) return { deleted, complete: false };
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return { deleted, complete: true };
}
