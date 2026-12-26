import { resolveStudentStatus, type AttendanceStatus } from '../attendance/attendance-store';
import { divisionLowIds } from '../attendance/low-attendance';
import type { ChatMessageRecord, ChatThreadRecord } from '../chat/chat-store';
import { listOpenExamIds } from '../marks/defined-exam-store';
import {
  listAssignmentMarks,
  newestByStudent,
  publishedMarks,
  type AssignmentMark,
  type PublishedMark,
} from '../marks/marks-entry-keys';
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

  await Promise.all(
    threadIds.map(async (threadId) => {
      const thread = await getJson<ChatThreadRecord>(kv, `${P.thread}${threadId}`);
      if (!thread || !studentIds.has(thread.student_id)) return;
      const msgIds = (await getJson<string[]>(kv, `${P.threadMsgs}${threadId}`)) ?? [];
      if (msgIds.length > 0) await getJson(kv, `${P.msg}${msgIds[msgIds.length - 1]}`);
    }),
  );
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

type SubjectMarks = { subject_id: string; subject_name: string; marks: AssignmentMark[] };

/** The marks of the class, one item for each subject and teacher. */
async function divisionMarks(kv: KVNamespace, classId: string, divisionId: string): Promise<SubjectMarks[]> {
  const [all, students, openExamIds] = await Promise.all([
    listTeachingAssignments(kv),
    listStudentsInDivision(kv, divisionId),
    listOpenExamIds(kv),
  ]);
  const studentIds = students.map((s) => s.id);
  return Promise.all(
    all
      .filter((a) => isActiveAssignment(a) && a.class_id === classId && a.division_id === divisionId)
      .map(async (a) => ({
        subject_id: a.subject_id,
        subject_name: (await getSubject(kv, a.subject_id))?.name ?? 'Subject',
        marks: await listAssignmentMarks(kv, a.id, studentIds, openExamIds),
      })),
  );
}

const average = (values: number[]) => Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);

const scoresOf = (marks: Iterable<PublishedMark>) =>
  [...marks].flatMap((mark) => (mark.score === null ? [] : [mark.score]));

/** The average of each child's newest mark. */
function subjectPerformance(subjects: SubjectMarks[]): TeacherChartPoint[] {
  const bySubject = new Map<string, { label: string; averages: number[] }>();
  for (const { subject_id, subject_name, marks } of subjects) {
    const scores = scoresOf(newestByStudent(marks).values());
    if (scores.length === 0) continue;
    const point = bySubject.get(subject_id) ?? { label: subject_name.split(' ')[0]!, averages: [] };
    point.averages.push(average(scores));
    bySubject.set(subject_id, point);
  }
  return [...bySubject.values()].slice(0, 5).map((p) => ({ label: p.label, value: average(p.averages) }));
}

/** One assessment is one subject in one exam. */
function recentAssessments(subjects: SubjectMarks[]): TeacherChartPoint[] {
  const rows = subjects.flatMap(({ marks }) => {
    const published = publishedMarks(marks);
    return [...new Set(published.map((mark) => mark.exam_id))].flatMap((examId) => {
      const ofExam = published.filter((mark) => mark.exam_id === examId);
      const scores = scoresOf(ofExam);
      return scores.length > 0 ? [{ value: average(scores), published_at: ofExam[0]!.published_at }] : [];
    });
  });
  rows.sort((a, b) => b.published_at.localeCompare(a.published_at));
  return rows.slice(0, 3).map((row, i) => ({ label: `Test ${i + 1}`, value: row.value }));
}

async function studentsNeedingAttention(
  kv: KVNamespace,
  subjects: SubjectMarks[],
  divisionId: string,
  today: string,
  lowIds: Set<string>,
): Promise<TeacherAttentionStudent[]> {
  const students = await listStudentsInDivision(kv, divisionId);
  const newest = subjects.map(({ marks }) => newestByStudent(marks));
  const out: TeacherAttentionStudent[] = [];

  await Promise.all(students.map((s) => getAttendanceMark(kv, divisionId, today, s.id)));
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

    for (const [index, { subject_name, marks }] of subjects.entries()) {
      const unfinished = marks.some((m) => m.student_id === student.id && m.status === 'draft' && m.score === null);
      const score = newest[index]!.get(student.id)?.score ?? null;
      if (!unfinished && (score === null || score >= 70)) continue;
      out.push({
        student_id: student.id,
        display_name: student.name,
        subject_name,
        issue: unfinished ? 'incomplete_work' : 'low_performance',
      });
      break;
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
  await Promise.all(ids.slice(0, 5).map((id) => getJson(kv, `${P.announceItem}${id}`)));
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

  await Promise.all(students.map((s) => getAttendanceMark(kv, active.division_id, today, s.id)));
  for (const student of students) {
    const mark = await getAttendanceMark(kv, active.division_id, today, student.id);
    const status = resolveStudentStatus(student, today, mark as never).status;
    if (status === 'present') present += 1;
    else if (status === 'absent') absent += 1;
    else if (status === 'leave') late += 1;
  }

  const marked = present + absent + late;
  const presentPct = marked > 0 ? Math.round((present / marked) * 100) : 0;
  const subjects = await divisionMarks(kv, active.class_id, active.division_id);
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
      subject_performance: subjectPerformance(subjects),
      recent_assessments: recentAssessments(subjects),
      students_attention: await studentsNeedingAttention(
        kv,
        subjects,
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
