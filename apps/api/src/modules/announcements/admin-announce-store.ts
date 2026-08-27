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
import { deliveryCountsForStudents } from './announce-store';

export type AdminAudience =
  | 'school'
  | 'class'
  | 'division'
  | 'student'
  | 'all_teachers'
  | 'teacher';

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

async function prependId(kv: KVNamespace, key: string, id: string): Promise<void> {
  const ids = (await getJson<string[]>(kv, key)) ?? [];
  ids.unshift(id);
  await putJson(kv, key, ids);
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
    if (student) out.push(student);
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
    in_reply_to?: string;
  },
): Promise<
  | {
      ok: true;
      announcement: AdminAnnouncementRecord;
      delivered_count: number;
      skipped_count: number;
    }
  | { ok: false; code: 'UNPROCESSABLE' }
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
  ];
  if (!validAudiences.includes(audience)) {
    return { ok: false, code: 'UNPROCESSABLE' };
  }

  if (input.in_reply_to) {
    const original = await getAdminAnnouncement(kv, input.in_reply_to);
    if (!original) return { ok: false, code: 'UNPROCESSABLE' };
  }

  const teacherAudience = audience === 'all_teachers' || audience === 'teacher';
  let delivered_count = 0;
  let skipped_count = 0;

  if (teacherAudience) {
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
    class_id: audience === 'class' || audience === 'division' ? (input.class_id ?? null) : null,
    division_id: audience === 'division' ? (input.division_id ?? null) : null,
    student_id: audience === 'student' ? (input.student_id ?? null) : null,
    teacher_id: audience === 'teacher' ? (input.teacher_id ?? null) : null,
    in_reply_to: input.in_reply_to ?? null,
    title,
    body,
    published_at,
  };

  await putJson(kv, `${P.item}${row.id}`, row);
  await prependId(kv, P.list, row.id);
  if (audience === 'school') await prependId(kv, P.school, row.id);
  if (audience === 'class' && row.class_id) await prependId(kv, `${P.class}${row.class_id}`, row.id);
  if (audience === 'division' && row.division_id) {
    await prependId(kv, `${P.division}${row.division_id}`, row.id);
  }
  if (audience === 'student' && row.student_id) {
    await prependId(kv, `${P.student}${row.student_id}`, row.id);
  }
  if (audience === 'all_teachers') await prependId(kv, P.teachers, row.id);
  if (audience === 'teacher' && row.teacher_id) {
    await prependId(kv, `${P.teacher}${row.teacher_id}`, row.id);
  }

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
  const [school, klass, division, targeted] = await Promise.all([
    loadIds(kv, P.school),
    loadIds(kv, `${P.class}${student.class_id}`),
    loadIds(kv, `${P.division}${student.division_id}`),
    loadIds(kv, `${P.student}${student.id}`),
  ]);
  const seen = new Set<string>();
  const merged: AdminAnnouncementRecord[] = [];
  for (const row of [...school, ...klass, ...division, ...targeted]) {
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
