import { findUserById } from '../auth/user-store';
import {
  getClass,
  getDivision,
  getStudent,
  getTeacher,
  listStudents,
  listStudentsInDivision,
  listTeachers,
  type StudentRecord,
  type TeacherRecord,
} from '../roster/roster-store';
import { hasAnyDues, listOverdueStudentIds } from '../fees/fees-store';
import { collectExpired, deleteRecords, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import { deliveryCountsForStudents } from './announce-store';
import { getCustomGroup, studentsByIds } from './custom-group-store';

export type AdminAudience =
  | 'school'
  | 'class'
  | 'division'
  | 'student'
  | 'all_teachers'
  | 'teacher'
  | 'fee_overdue'
  | 'custom_group';

export type AdminAnnouncementRecord = {
  id: string;
  author_user_id: string;
  author_display_name: string;
  audience: AdminAudience;
  class_id: string | null;
  division_id: string | null;
  student_id: string | null;
  teacher_id: string | null;
  in_reply_to: string | null;
  /** F25 — `fee_overdue` only: the filter used. */
  min_days_overdue?: number;
  /** F23 — `custom_group` only: the group, with its name when this was published. */
  group_id?: string;
  group_name?: string;
  /** F23/F25 — the students matched when this was published. */
  segment_student_ids?: string[];
  title: string;
  body: string;
  published_at: string;
};

const P = {
  item: 'announce:admin:item:',
  list: 'announce:admin:list',
  school: 'announce:admin:school',
  class: 'announce:admin:class:',
  division: 'announce:admin:division:',
  student: 'announce:admin:student:',
  teachers: 'announce:admin:teachers',
  teacher: 'announce:admin:teacher:',
  segment: 'announce:admin:segment',
};

const TITLE_MAX = 200;
const BODY_MAX = 8000;
const MIN_DAYS_MAX = 3650;

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

async function prependId(kv: KVNamespace, key: string, id: string): Promise<void> {
  const ids = (await getJson<string[]>(kv, key)) ?? [];
  ids.unshift(id);
  await putJson(kv, key, ids);
}

/** The list that readers of this announcement use. */
function audienceListKey(row: AdminAnnouncementRecord): string | null {
  switch (row.audience) {
    case 'school':
      return P.school;
    case 'class':
      return row.class_id ? `${P.class}${row.class_id}` : null;
    case 'division':
      return row.division_id ? `${P.division}${row.division_id}` : null;
    case 'student':
      return row.student_id ? `${P.student}${row.student_id}` : null;
    case 'all_teachers':
      return P.teachers;
    case 'teacher':
      return row.teacher_id ? `${P.teacher}${row.teacher_id}` : null;
    case 'fee_overdue':
    case 'custom_group':
      return P.segment;
  }
}

export function toAdminAnnouncementSummary(row: AdminAnnouncementRecord) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    published_at: row.published_at,
    audience: row.audience,
    class_id: row.class_id,
    division_id: row.division_id,
    student_id: row.student_id,
    teacher_id: row.teacher_id,
    min_days_overdue: row.min_days_overdue ?? null,
    group_id: row.group_id ?? null,
    group_name: row.group_name ?? null,
    in_reply_to: row.in_reply_to,
    author_user_id: row.author_user_id,
    author_display_name: row.author_display_name,
  };
}

export async function getAdminAnnouncement(
  kv: KVNamespace,
  id: string,
): Promise<AdminAnnouncementRecord | null> {
  return getJson<AdminAnnouncementRecord>(kv, `${P.item}${id}`);
}

async function studentRecordsFromViews(
  kv: KVNamespace,
  filter?: (classId: string) => boolean,
): Promise<StudentRecord[]> {
  const views = await listStudents(kv);
  const out: StudentRecord[] = [];
  for (const view of views) {
    if (filter && !filter(view.class_id)) continue;
    const student = await getStudent(kv, view.id);
    if (student?.status === 'active') out.push(student);
  }
  return out;
}

async function studentsForAudience(
  kv: KVNamespace,
  input: {
    audience: AdminAudience;
    class_id?: string;
    division_id?: string;
    student_id?: string;
  },
): Promise<{ ok: true; students: StudentRecord[] } | { ok: false; code: 'UNPROCESSABLE' }> {
  if (input.audience === 'school') {
    return { ok: true, students: await studentRecordsFromViews(kv) };
  }

  if (input.audience === 'class') {
    if (!input.class_id || !(await getClass(kv, input.class_id))) {
      return { ok: false, code: 'UNPROCESSABLE' };
    }
    return {
      ok: true,
      students: await studentRecordsFromViews(kv, (classId) => classId === input.class_id),
    };
  }

  if (input.audience === 'division') {
    if (!input.class_id || !input.division_id) return { ok: false, code: 'UNPROCESSABLE' };
    const division = await getDivision(kv, input.division_id);
    if (!division || division.class_id !== input.class_id) return { ok: false, code: 'UNPROCESSABLE' };
    if (!(await getClass(kv, input.class_id))) return { ok: false, code: 'UNPROCESSABLE' };
    return { ok: true, students: await listStudentsInDivision(kv, input.division_id) };
  }

  if (!input.student_id) return { ok: false, code: 'UNPROCESSABLE' };
  const student = await getStudent(kv, input.student_id);
  if (!student) return { ok: false, code: 'UNPROCESSABLE' };
  return { ok: true, students: [student] };
}

export type FeeOverdueFilters = {
  class_id?: string | null;
  division_id?: string | null;
  min_days_overdue?: unknown;
};

/**
 * F25 — students with overdue fees right now, optionally in one class or division.
 * Always computed from the live ledger, so a family that has just paid is left out (AC 8).
 */
async function studentsWithOverdueFees(
  kv: KVNamespace,
  filters: FeeOverdueFilters,
): Promise<{ ok: true; students: StudentRecord[]; minDays: number } | { ok: false; code: 'UNPROCESSABLE' }> {
  const minDays = filters.min_days_overdue ?? 1;
  if (typeof minDays !== 'number' || !Number.isInteger(minDays) || minDays < 1 || minDays > MIN_DAYS_MAX) {
    return { ok: false, code: 'UNPROCESSABLE' };
  }
  const { class_id: classId, division_id: divisionId } = filters;
  if (classId && !(await getClass(kv, classId))) return { ok: false, code: 'UNPROCESSABLE' };
  if (divisionId) {
    const division = await getDivision(kv, divisionId);
    if (!classId || division?.class_id !== classId) return { ok: false, code: 'UNPROCESSABLE' };
  }
  const ids = await listOverdueStudentIds(kv, minDays);
  const students = (await Promise.all(ids.map((id) => getStudent(kv, id)))).filter(
    (s): s is StudentRecord =>
      s?.status === 'active' && (!classId || s.class_id === classId) && (!divisionId || s.division_id === divisionId),
  );
  return { ok: true, students, minDays };
}

/** F25 AC 3/10 — counts only, never names. */
export async function previewFeeOverdue(kv: KVNamespace, filters: FeeOverdueFilters) {
  const [resolved, available] = await Promise.all([studentsWithOverdueFees(kv, filters), hasAnyDues(kv)]);
  if (!resolved.ok) return resolved;
  const counts = await deliveryCountsForStudents(kv, resolved.students);
  return {
    ok: true as const,
    preview: {
      available,
      student_count: resolved.students.length,
      deliverable_count: counts.delivered,
      skipped_count: counts.skipped,
    },
  };
}

function deliveryCountsForTeachers(teachers: TeacherRecord[]): { delivered: number; skipped: number } {
  let delivered = 0;
  let skipped = 0;
  for (const teacher of teachers) {
    if (teacher.status === 'active') delivered += 1;
    else skipped += 1;
  }
  return { delivered, skipped };
}

async function teachersForAudience(
  kv: KVNamespace,
  input: { audience: AdminAudience; teacher_id?: string },
): Promise<{ ok: true; teachers: TeacherRecord[] } | { ok: false; code: 'UNPROCESSABLE' }> {
  if (input.audience === 'all_teachers') {
    return { ok: true, teachers: await listTeachers(kv) };
  }
  if (!input.teacher_id) return { ok: false, code: 'UNPROCESSABLE' };
  const teacher = await getTeacher(kv, input.teacher_id);
  if (!teacher) return { ok: false, code: 'UNPROCESSABLE' };
  return { ok: true, teachers: [teacher] };
}

/** F24 — how many people a school, class, division or all-teachers announcement would reach. */
export async function previewAdminAudience(
  kv: KVNamespace,
  input: { audience: 'school' | 'class' | 'division' | 'all_teachers'; class_id?: string; division_id?: string },
): Promise<{ delivered: number; skipped: number } | null> {
  if (input.audience === 'all_teachers') return deliveryCountsForTeachers(await listTeachers(kv));
  const resolved = await studentsForAudience(kv, input);
  return resolved.ok ? deliveryCountsForStudents(kv, resolved.students) : null;
}

export async function createAdminAnnouncement(
  kv: KVNamespace,
  input: {
    userId: string;
    title: string;
    body: string;
    audience: string;
    class_id?: string;
    division_id?: string;
    student_id?: string;
    teacher_id?: string;
    min_days_overdue?: unknown;
    group_id?: string;
    in_reply_to?: string;
  },
): Promise<
  | {
      ok: true;
      announcement: AdminAnnouncementRecord;
      delivered_count: number;
      skipped_count: number;
    }
  | { ok: false; code: 'UNPROCESSABLE' | 'NO_MATCHING_STUDENTS' }
> {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || !body || title.length > TITLE_MAX || body.length > BODY_MAX) {
    return { ok: false, code: 'UNPROCESSABLE' };
  }

  const audience = input.audience as AdminAudience;
  const validAudiences: AdminAudience[] = [
    'school',
    'class',
    'division',
    'student',
    'all_teachers',
    'teacher',
    'fee_overdue',
    'custom_group',
  ];
  if (!validAudiences.includes(audience)) {
    return { ok: false, code: 'UNPROCESSABLE' };
  }

  let segmentFilters: FeeOverdueFilters = input;
  let correctedGroup: AdminAnnouncementRecord | null = null;
  if (input.in_reply_to) {
    const original = await getAdminAnnouncement(kv, input.in_reply_to);
    if (!original) return { ok: false, code: 'UNPROCESSABLE' };
    // F25 AC 9 — a correction keeps the original's segment rules, whatever the client sends.
    if (audience === 'fee_overdue' || original.audience === 'fee_overdue') {
      if (audience !== original.audience) return { ok: false, code: 'UNPROCESSABLE' };
      segmentFilters = original;
    }
    // F23 — a correction goes to whoever got the original, even if the group has changed since.
    if (audience === 'custom_group' || original.audience === 'custom_group') {
      if (audience !== original.audience) return { ok: false, code: 'UNPROCESSABLE' };
      correctedGroup = original;
    }
  }

  const teacherAudience = audience === 'all_teachers' || audience === 'teacher';
  let delivered_count = 0;
  let skipped_count = 0;
  let segment: Pick<
    AdminAnnouncementRecord,
    'min_days_overdue' | 'group_id' | 'group_name' | 'segment_student_ids'
  > | null = null;

  if (audience === 'fee_overdue') {
    const resolved = await studentsWithOverdueFees(kv, segmentFilters);
    if (!resolved.ok) return resolved;
    if (resolved.students.length === 0) return { ok: false, code: 'NO_MATCHING_STUDENTS' };
    const counts = await deliveryCountsForStudents(kv, resolved.students);
    delivered_count = counts.delivered;
    skipped_count = counts.skipped;
    segment = {
      min_days_overdue: resolved.minDays,
      segment_student_ids: resolved.students.map((s) => s.id),
    };
  } else if (audience === 'custom_group') {
    const group = correctedGroup || !input.group_id ? null : await getCustomGroup(kv, input.group_id);
    if (!correctedGroup && !group) return { ok: false, code: 'UNPROCESSABLE' };
    const students = await studentsByIds(
      kv,
      correctedGroup?.segment_student_ids ?? group?.student_ids ?? [],
    );
    if (students.length === 0) return { ok: false, code: 'NO_MATCHING_STUDENTS' };
    const counts = await deliveryCountsForStudents(kv, students);
    delivered_count = counts.delivered;
    skipped_count = counts.skipped;
    segment = {
      group_id: correctedGroup?.group_id ?? group?.id,
      group_name: correctedGroup?.group_name ?? group?.name,
      segment_student_ids: students.map((s) => s.id),
    };
  } else if (teacherAudience) {
    const resolvedTeachers = await teachersForAudience(kv, {
      audience,
      teacher_id: input.teacher_id,
    });
    if (!resolvedTeachers.ok) return resolvedTeachers;
    const counts = deliveryCountsForTeachers(resolvedTeachers.teachers);
    delivered_count = counts.delivered;
    skipped_count = counts.skipped;
  } else {
    const resolved = await studentsForAudience(kv, {
      audience,
      class_id: input.class_id,
      division_id: input.division_id,
      student_id: input.student_id,
    });
    if (!resolved.ok) return resolved;
    const counts = await deliveryCountsForStudents(kv, resolved.students);
    delivered_count = counts.delivered;
    skipped_count = counts.skipped;
  }

  const author = await findUserById(kv, input.userId);
  const published_at = new Date().toISOString();
  const row: AdminAnnouncementRecord = {
    id: `ann_${crypto.randomUUID().slice(0, 12)}`,
    author_user_id: input.userId,
    author_display_name: author?.display_name ?? 'Admin',
    audience,
    class_id: audience === 'fee_overdue'
      ? segmentFilters.class_id || null
      : audience === 'class' || audience === 'division'
        ? (input.class_id ?? null)
        : null,
    division_id: audience === 'fee_overdue'
      ? segmentFilters.division_id || null
      : audience === 'division'
        ? (input.division_id ?? null)
        : null,
    student_id: audience === 'student' ? (input.student_id ?? null) : null,
    teacher_id: audience === 'teacher' ? (input.teacher_id ?? null) : null,
    in_reply_to: input.in_reply_to ?? null,
    ...segment,
    title,
    body,
    published_at,
  };

  await putJson(kv, `${P.item}${row.id}`, row);
  await prependId(kv, P.list, row.id);
  const audienceKey = audienceListKey(row);
  if (audienceKey) await prependId(kv, audienceKey, row.id);

  return {
    ok: true,
    announcement: row,
    delivered_count,
    skipped_count,
  };
}

export async function listAdminAnnouncements(
  kv: KVNamespace,
  opts?: { limit?: number; cursor?: string | null },
): Promise<{ data: AdminAnnouncementRecord[]; next_cursor: string | null }> {
  const ids = (await getJson<string[]>(kv, P.list)) ?? [];
  const limit = Math.min(Math.max(opts?.limit ?? 20, 1), 50);
  let start = 0;
  if (opts?.cursor) {
    const idx = ids.indexOf(opts.cursor);
    start = idx >= 0 ? idx + 1 : 0;
  }
  const slice = ids.slice(start, start + limit);
  const data: AdminAnnouncementRecord[] = [];
  for (const id of slice) {
    const row = await getAdminAnnouncement(kv, id);
    if (row) data.push(row);
  }
  const last = slice[slice.length - 1];
  const next_cursor = last && start + slice.length < ids.length ? last : null;
  return { data, next_cursor };
}

async function loadIds(kv: KVNamespace, key: string): Promise<AdminAnnouncementRecord[]> {
  const ids = (await getJson<string[]>(kv, key)) ?? [];
  const out: AdminAnnouncementRecord[] = [];
  for (const id of ids) {
    const row = await getAdminAnnouncement(kv, id);
    if (row) out.push(row);
  }
  return out;
}

export async function listVisibleAdminAnnouncements(
  kv: KVNamespace,
  student: { id: string; class_id: string; division_id: string },
): Promise<AdminAnnouncementRecord[]> {
  const [school, klass, division, targeted, segment] = await Promise.all([
    loadIds(kv, P.school),
    loadIds(kv, `${P.class}${student.class_id}`),
    loadIds(kv, `${P.division}${student.division_id}`),
    loadIds(kv, `${P.student}${student.id}`),
    loadIds(kv, P.segment),
  ]);
  // The snapshot decides, so a notice stays visible after the fee is paid (F25) or the group changes (F23).
  const snapshots = segment.filter((row) => row.segment_student_ids?.includes(student.id));
  const seen = new Set<string>();
  const merged: AdminAnnouncementRecord[] = [];
  for (const row of [...school, ...klass, ...division, ...targeted, ...snapshots]) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    merged.push(row);
  }
  merged.sort((a, b) => b.published_at.localeCompare(a.published_at));
  return merged;
}

export async function listVisibleAdminAnnouncementsForTeacher(
  kv: KVNamespace,
  teacherId: string,
): Promise<AdminAnnouncementRecord[]> {
  const [allTeachers, targeted] = await Promise.all([
    loadIds(kv, P.teachers),
    loadIds(kv, `${P.teacher}${teacherId}`),
  ]);
  const seen = new Set<string>();
  const merged: AdminAnnouncementRecord[] = [];
  for (const row of [...allTeachers, ...targeted]) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    merged.push(row);
  }
  merged.sort((a, b) => b.published_at.localeCompare(a.published_at));
  return merged;
}

/** F29 — deletes office announcements published before the cutoff. */
export async function purgeAdminAnnouncements(
  kv: KVNamespace,
  cutoff: string,
  budget: OpBudget,
): Promise<{ deleted: number; complete: boolean }> {
  if (!budget.take(3)) return { deleted: 0, complete: false };
  const expired = await collectExpired<AdminAnnouncementRecord>(
    kv,
    ((await getJson<string[]>(kv, P.list)) ?? []).reverse(),
    (id) => `${P.item}${id}`,
    (row) => row.published_at,
    cutoff,
    budget,
  );
  const byList = new Map<string, string[]>();
  for (const row of expired.rows) {
    await kv.delete(`${P.item}${row.id}`);
    const key = audienceListKey(row);
    if (key) byList.set(key, [...(byList.get(key) ?? []), row.id]);
  }
  for (const [key, ids] of byList) await dropFromIndex(kv, key, ids);
  if (expired.ids.length > 0) await dropFromIndex(kv, P.list, expired.ids);
  return { deleted: expired.rows.length, complete: expired.complete };
}

export async function countStudentAnnouncements(kv: KVNamespace, studentId: string): Promise<number> {
  return ((await getJson<string[]>(kv, `${P.student}${studentId}`)) ?? []).length;
}

/** F31 — deletes announcements sent to this child's family alone. */
export async function eraseStudentAnnouncements(
  kv: KVNamespace,
  studentId: string,
  budget: OpBudget,
): Promise<ErasedPart> {
  if (!budget.take(5)) return { deleted: 0, complete: false };
  const key = `${P.student}${studentId}`;
  const ids = (await getJson<string[]>(kv, key)) ?? [];
  const { done, complete } = await deleteRecords(kv, ids, (id) => `${P.item}${id}`, budget);
  if (done.length > 0) await dropFromIndex(kv, P.list, done);
  if (complete) await kv.delete(key);
  else await dropFromIndex(kv, key, done);
  return { deleted: done.length, complete };
}
