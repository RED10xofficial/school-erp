import { resolveStudentStatus, type AttendanceStatus } from '../attendance/attendance-store';
import { divisionLowIds } from '../attendance/low-attendance';
import type { ChatMessageRecord, ChatThreadRecord } from '../chat/chat-store';
import type { MarksEntryRecord } from '../marks/marks-store';
import { findUserById } from '../auth/user-store';
import {
  findTeacherByUserId,
  getClass,
  getDivision,
  getSubject,
  listClassTeachers,
  listStudentsInDivision,
  listTeachingAssignments,
  type ClassTeacherRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';
import { teacherCovers } from '../staff-leave/cover-store';
import { teacherTimetable, weekdayIst } from '../timetable/timetable-store';

export type TeacherClassOption = {
  division_id: string;
  class_id: string;
  class_name: string;
  division_name: string;
  label: string;
  role: 'main' | 'secondary';
};

export type TeacherOverviewStat = {
  id: 'students' | 'present' | 'absent' | 'pending_messages';
  value: number;
};

export type TeacherAttendanceSummary = {
  present_pct: number;
  present: number;
  absent: number;
  late: number;
};

export type TeacherChartPoint = { label: string; value: number };

export type TeacherAttentionStudent = {
  student_id: string;
  display_name: string;
  subject_name: string;
  issue: 'low_performance' | 'incomplete_work' | 'attendance_concern';
};

export type TeacherScheduleItem = {
  time: string;
  subject_name: string;
  class_label: string;
  /** F40 — the teacher whose lesson this is, when taken as a substitute. */
  instead_of?: string;
};

export type TeacherDashboardAnnouncement = {
  id: string;
  title: string;
  body: string;
  published_at: string;
};

export type TeacherDashboardPayload = {
  teacher: { display_name: string; role_label: string };
  active_division_id: string;
  classes: TeacherClassOption[];
  overview: TeacherOverviewStat[];
  attendance_summary: TeacherAttendanceSummary;
  subject_performance: TeacherChartPoint[];
  recent_assessments: TeacherChartPoint[];
  students_attention: TeacherAttentionStudent[];
  schedule: TeacherScheduleItem[];
  announcements: TeacherDashboardAnnouncement[];
};

const P = {
  mark: 'attendance:mark:',
  entry: 'marks:entry:',
  thread: 'chat:thread:',
  threadMsgs: 'chat:thread_msgs:',
  msg: 'chat:msg:',
  announceList: 'announce:list:',
  announceItem: 'announce:item:',
};

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

function isActiveAssignment(row: TeachingAssignmentRecord, onDate = new Date().toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}

async function listTeacherClassOptions(
  kv: KVNamespace,
  teacherId: string,
): Promise<TeacherClassOption[]> {
  const classTeacherRows = (await listClassTeachers(kv)).filter((r) => r.teacher_id === teacherId);
  const teachingRows = (await listTeachingAssignments(kv)).filter(
    (r) => r.teacher_id === teacherId && isActiveAssignment(r),
  );

  const byDivision = new Map<string, { classTeacher: ClassTeacherRecord | null; teaching: boolean }>();

  for (const ct of classTeacherRows) {
    byDivision.set(ct.division_id, { classTeacher: ct, teaching: true });
  }
  for (const ta of teachingRows) {
    const existing = byDivision.get(ta.division_id);
    if (existing) existing.teaching = true;
    else byDivision.set(ta.division_id, { classTeacher: null, teaching: true });
  }

  const out: TeacherClassOption[] = [];
  for (const [divisionId, meta] of byDivision) {
    const classId = meta.classTeacher?.class_id ?? teachingRows.find((t) => t.division_id === divisionId)?.class_id;
    if (!classId) continue;
    const klass = await getClass(kv, classId);
    const division = await getDivision(kv, divisionId);
    if (!klass || !division) continue;
    out.push({
      division_id: divisionId,
      class_id: classId,
      class_name: klass.name,
      division_name: division.name,
      label: `${klass.name} · ${division.name}`,
      role: meta.classTeacher ? 'main' : 'secondary', // F26 AC-13
    });
  }

  out.sort((a, b) => {
    if (a.role !== b.role) return a.role === 'main' ? -1 : 1;
    return a.label.localeCompare(b.label);
  });
  return out;
}

async function teacherCanAccessDivision(
  kv: KVNamespace,
  teacherId: string,
  divisionId: string,
): Promise<boolean> {
  const options = await listTeacherClassOptions(kv, teacherId);
  return options.some((o) => o.division_id === divisionId);
}

async function getAttendanceMark(
  kv: KVNamespace,
  divisionId: string,
  date: string,
  studentId: string,
) {
  return getJson<{ status: AttendanceStatus }>(kv, `${P.mark}${divisionId}:${date}:${studentId}`);
}

async function countPendingParentMessages(
  kv: KVNamespace,
  divisionId: string,
  teacherUserId: string,
): Promise<number> {
  const students = await listStudentsInDivision(kv, divisionId);
  const studentIds = new Set(students.map((s) => s.id));
  const threadIds = (await getJson<string[]>(kv, 'chat:list:threads')) ?? [];
  let pending = 0;

  for (const threadId of threadIds) {
    const thread = await getJson<ChatThreadRecord>(kv, `${P.thread}${threadId}`);
    if (!thread || !studentIds.has(thread.student_id)) continue;

    const msgIds = (await getJson<string[]>(kv, `${P.threadMsgs}${threadId}`)) ?? [];
    if (msgIds.length === 0) continue;
    const lastId = msgIds[msgIds.length - 1];
    const lastMsg = await getJson<ChatMessageRecord>(kv, `${P.msg}${lastId}`);
    if (lastMsg?.sender_role === 'LinkedContact' && lastMsg.sender_user_id !== teacherUserId) {
      pending += 1;
    }
  }
  return pending;
}

async function subjectPerformanceForDivision(
  kv: KVNamespace,
  classId: string,
  divisionId: string,
): Promise<TeacherChartPoint[]> {
  const assignments = (await listTeachingAssignments(kv)).filter(
    (a) => isActiveAssignment(a) && a.class_id === classId && a.division_id === divisionId,
  );
  const students = await listStudentsInDivision(kv, divisionId);
  const bySubject = new Map<string, number[]>();

  for (const assignment of assignments) {
    const scores: number[] = [];
    for (const student of students) {
      const entry = await getJson<MarksEntryRecord>(
        kv,
        `${P.entry}${assignment.id}:${student.id}`,
      );
      if (entry?.status === 'published' && entry.score != null) scores.push(entry.score);
    }
    if (scores.length === 0) continue;
    const avg = Math.round(scores.reduce((s, v) => s + v, 0) / scores.length);
    const existing = bySubject.get(assignment.subject_id) ?? [];
    existing.push(avg);
    bySubject.set(assignment.subject_id, existing);
  }

  const out: TeacherChartPoint[] = [];
  for (const [subjectId, avgs] of bySubject) {
    const subject = await getSubject(kv, subjectId);
    const label = subject?.name.split(' ')[0] ?? subject?.name ?? 'Subject';
    out.push({
      label,
      value: Math.round(avgs.reduce((s, v) => s + v, 0) / avgs.length),
    });
  }
  return out.slice(0, 5);
}

async function recentAssessmentsForDivision(
  kv: KVNamespace,
  classId: string,
  divisionId: string,
): Promise<TeacherChartPoint[]> {
  const assignments = (await listTeachingAssignments(kv)).filter(
    (a) => isActiveAssignment(a) && a.class_id === classId && a.division_id === divisionId,
  );
  const students = await listStudentsInDivision(kv, divisionId);
  const rows: Array<{ label: string; value: number; published_at: string }> = [];

  for (const assignment of assignments) {
    const scores: number[] = [];
    let latestPublished: string | null = null;
    for (const student of students) {
      const entry = await getJson<MarksEntryRecord>(
        kv,
        `${P.entry}${assignment.id}:${student.id}`,
      );
      if (entry?.status === 'published' && entry.score != null) {
        scores.push(entry.score);
        if (entry.published_at && (!latestPublished || entry.published_at > latestPublished)) {
          latestPublished = entry.published_at;
        }
      }
    }
    if (scores.length === 0 || !latestPublished) continue;
    const subject = await getSubject(kv, assignment.subject_id);
    rows.push({
      label: subject?.name ?? 'Test',
      value: Math.round(scores.reduce((s, v) => s + v, 0) / scores.length),
      published_at: latestPublished,
    });
  }

  rows.sort((a, b) => b.published_at.localeCompare(a.published_at));
  return rows.slice(0, 3).map((row, i) => ({
    label: `Test ${i + 1}`,
    value: row.value,
  }));
}

async function studentsNeedingAttention(
  kv: KVNamespace,
  classId: string,
  divisionId: string,
  today: string,
  lowIds: Set<string>,
): Promise<TeacherAttentionStudent[]> {
  const students = await listStudentsInDivision(kv, divisionId);
  const assignments = (await listTeachingAssignments(kv)).filter(
    (a) => isActiveAssignment(a) && a.class_id === classId && a.division_id === divisionId,
  );
  const out: TeacherAttentionStudent[] = [];

  for (const student of students) {
    if (out.length >= 5) break;

    const mark = await getAttendanceMark(kv, divisionId, today, student.id);
    const status = resolveStudentStatus(student, today, mark as never).status;
    if (status === 'absent' || lowIds.has(student.id)) {
      out.push({
        student_id: student.id,
        display_name: student.name,
        subject_name: '—',
        issue: 'attendance_concern',
      });
      continue;
    }

    for (const assignment of assignments) {
      const entry = await getJson<MarksEntryRecord>(
        kv,
        `${P.entry}${assignment.id}:${student.id}`,
      );
      const subject = await getSubject(kv, assignment.subject_id);
      const subjectName = subject?.name ?? 'Subject';

      if (entry?.status === 'draft' && entry.score == null) {
        out.push({
          student_id: student.id,
          display_name: student.name,
          subject_name: subjectName,
          issue: 'incomplete_work',
        });
        break;
      }
      if (entry?.status === 'published' && entry.score != null && entry.score < 70) {
        out.push({
          student_id: student.id,
          display_name: student.name,
          subject_name: subjectName,
          issue: 'low_performance',
        });
        break;
      }
    }
  }
  return out.slice(0, 3);
}

/** The teacher's own lessons today, in every class (F34), and those taken for others (F40). */
async function todaysLessons(kv: KVNamespace, userId: string, teacherId: string): Promise<TeacherScheduleItem[]> {
  const today = weekdayIst();
  const [own, covers] = await Promise.all([teacherTimetable(kv, userId), teacherCovers(kv, teacherId, 0)]);
  return [
    ...own.lessons
      .filter((lesson) => lesson.day === today)
      .map(({ start, subject_name, class_name, division_name }) => ({
        time: start,
        subject_name,
        class_label: `${class_name} ${division_name}`,
      })),
    ...covers
      .filter((cover) => cover.kind === 'lesson')
      .map(({ start, subject_name, class_label, absent_name }) => ({
        time: start,
        subject_name,
        class_label,
        instead_of: absent_name,
      })),
  ].sort((a, b) => a.time.localeCompare(b.time));
}

async function announcementsForDivision(
  kv: KVNamespace,
  classId: string,
  divisionId: string,
): Promise<TeacherDashboardAnnouncement[]> {
  const ids = (await getJson<string[]>(kv, `${P.announceList}${classId}:${divisionId}`)) ?? [];
  const out: TeacherDashboardAnnouncement[] = [];
  for (const id of ids.slice(0, 5)) {
    const row = await getJson<{ id: string; title: string; body: string; published_at: string }>(
      kv,
      `${P.announceItem}${id}`,
    );
    if (row) {
      out.push({
        id: row.id,
        title: row.title,
        body: row.body.trim() || row.title,
        published_at: row.published_at,
      });
    }
  }
  return out;
}

export async function buildTeacherDashboard(
  kv: KVNamespace,
  userId: string,
  divisionId?: string | null,
): Promise<
  | { ok: true; dashboard: TeacherDashboardPayload }
  | { ok: false; code: 'NOT_TEACHER' | 'NO_CLASS' | 'FORBIDDEN' }
> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };

  const user = await findUserById(kv, userId);
  const classes = await listTeacherClassOptions(kv, teacher.id);
  if (classes.length === 0) return { ok: false, code: 'NO_CLASS' };

  const active =
    classes.find((c) => c.division_id === divisionId) ??
    classes.find((c) => c.role === 'main') ??
    classes[0];

  if (divisionId && active.division_id !== divisionId) {
    const allowed = await teacherCanAccessDivision(kv, teacher.id, divisionId);
    if (!allowed) return { ok: false, code: 'FORBIDDEN' };
  }

  const today = new Date().toISOString().slice(0, 10);
  const students = await listStudentsInDivision(kv, active.division_id);
  let present = 0;
  let absent = 0;
  let late = 0;

  for (const student of students) {
    const mark = await getAttendanceMark(kv, active.division_id, today, student.id);
    const status = resolveStudentStatus(student, today, mark as never).status;
    if (status === 'present') present += 1;
    else if (status === 'absent') absent += 1;
    else if (status === 'leave') late += 1;
  }

  const marked = present + absent + late;
  const presentPct = marked > 0 ? Math.round((present / marked) * 100) : 0;
  const pendingMessages = await countPendingParentMessages(kv, active.division_id, userId);

  const roleLabel =
    active.role === 'main'
      ? `Class Teacher · ${active.class_name} ${active.division_name}`
      : `${active.class_name} ${active.division_name}`;

  return {
    ok: true,
    dashboard: {
      teacher: {
        display_name: user?.display_name ?? teacher.display_name,
        role_label: roleLabel,
      },
      active_division_id: active.division_id,
      classes,
      overview: [
        { id: 'students', value: students.length },
        { id: 'present', value: present },
        { id: 'absent', value: absent },
        { id: 'pending_messages', value: pendingMessages },
      ],
      attendance_summary: {
        present_pct: presentPct,
        present,
        absent,
        late,
      },
      subject_performance: await subjectPerformanceForDivision(kv, active.class_id, active.division_id),
      recent_assessments: await recentAssessmentsForDivision(kv, active.class_id, active.division_id),
      students_attention: await studentsNeedingAttention(
        kv,
        active.class_id,
        active.division_id,
        today,
        // Low attendance is shown only to the class teacher.
        active.role === 'main' ? await divisionLowIds(kv, active.division_id) : new Set<string>(),
      ),
      schedule: await todaysLessons(kv, userId, teacher.id),
      announcements: await announcementsForDivision(kv, active.class_id, active.division_id),
    },
  };
}
