import { listParentInbox } from '../announcements/parent-inbox';
import {
  getTodayStatusForStudent,
  listLinkedContactAttendance,
  presentShare,
  type AttendanceStatus,
  type DayHalf,
} from '../attendance/attendance-store';
import { listLinkedContactMarks } from '../marks/marks-store';
import { listOpenExamIds } from '../marks/defined-exam-store';
import { listAssignmentMarks, publishedMarks, type PublishedMark } from '../marks/marks-entry-keys';
import {
  getStudent,
  linkedContactStudentView,
  listTeachingAssignments,
  type StudentRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';
import { computeClassRank } from './dashboard-rank';
import { getStudentInsights } from './student-insights-store';

export type DashboardStatCard = {
  id: 'marks' | 'attendance' | 'study_hours';
  value: string;
  subtext: string;
};

export type DashboardChartPoint = { label: string; value: number };

export type DashboardRank = {
  rank: number | null;
  rank_label: string;
  tier: string | null;
  trend: 'up' | 'down' | 'flat' | null;
};

export type DashboardActivity = {
  id: string;
  title: string;
  subtitle: string;
  icon: 'sports' | 'arts' | 'music' | 'other';
};

export type DashboardAnnouncementItem = {
  id: string;
  body: string;
  published_at: string;
  type: 'general' | 'marks';
};

export type DashboardBriefing = {
  today_attendance: AttendanceStatus;
  /** HH:MM when the child came late today (F36). */
  today_late_at: string | null;
  /** F49 — leave for half of today. */
  today_half_leave: DayHalf | null;
  latest_exam: { label: string; total: number } | null;
};

export type DashboardPayload = {
  greeting_subtext_ml: string;
  briefing: DashboardBriefing;
  stats: DashboardStatCard[];
  subject_performance: DashboardChartPoint[];
  recent_tests: DashboardChartPoint[];
  rank: DashboardRank;
  activities: DashboardActivity[];
  announcements: DashboardAnnouncementItem[];
};

function isActiveAssignment(row: TeachingAssignmentRecord, onDate = new Date().toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}

function marksSubtext(pct: number | null): string {
  if (pct == null) return '—';
  if (pct >= 85) return 'Excellent!';
  if (pct >= 70) return 'Good!';
  return 'Keep going!';
}

function attendanceSubtext(pct: number | null): string {
  if (pct == null) return '—';
  if (pct >= 90) return 'Great!';
  if (pct >= 75) return 'Good!';
  return 'Improve!';
}

function studyHoursSubtext(hours: number): string {
  if (hours >= 2) return 'Keep it up!';
  if (hours >= 1) return 'Good pace!';
  if (hours > 0) return 'Nice start!';
  return 'Log study time';
}

function formatStudyHours(hours: number): string {
  if (hours <= 0) return '—';
  if (Number.isInteger(hours)) return `${hours}h`;
  return `${hours.toFixed(1)}h`;
}

function computeAttendancePct(items: Array<{ status: AttendanceStatus; half_leave: DayHalf | null }>): number | null {
  const marked = items.filter((i) => i.status !== 'unmarked');
  if (marked.length === 0) return null;
  const present = marked.reduce((sum, i) => sum + presentShare(i.status, i.half_leave), 0);
  return Math.round((present / marked.length) * 100);
}

function studentInAssignment(student: StudentRecord, assignment: TeachingAssignmentRecord) {
  return student.class_id === assignment.class_id && student.division_id === assignment.division_id;
}

/** Every published mark of the child in the present class, the newest first. */
async function childPublishedMarks(kv: KVNamespace, student: StudentRecord): Promise<PublishedMark[]> {
  const [all, openExamIds] = await Promise.all([listTeachingAssignments(kv), listOpenExamIds(kv)]);
  const assignments = all.filter((a) => isActiveAssignment(a) && studentInAssignment(student, a));
  const marks = await Promise.all(assignments.map((a) => listAssignmentMarks(kv, a.id, [student.id], openExamIds)));
  return publishedMarks(marks.flat());
}

const isScored = (mark: PublishedMark): mark is PublishedMark & { score: number } => mark.score !== null;

/**
 * Teachers publish their subjects at different times, so the marks of an exam are put together by
 * exam. Marks outside an exam belong together only when they were published together.
 */
function latestExamTotal(marks: PublishedMark[]): { label: string; total: number } | null {
  const scored = marks.filter(isScored);
  const latest = scored[0];
  if (!latest) return null;
  const batch = scored.filter(
    (m) => m.exam_id === latest.exam_id && (latest.exam_id || m.published_at === latest.published_at),
  );
  return { label: 'Latest exam', total: batch.reduce((sum, m) => sum + m.score, 0) };
}

function recentTestPoints(marks: PublishedMark[]): DashboardChartPoint[] {
  return marks
    .filter(isScored)
    .slice(0, 3)
    .map((mark, i) => ({ label: `Test ${i + 1}`, value: mark.score }));
}

export async function buildLinkedContactDashboard(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string,
): Promise<DashboardPayload> {
  // Independent reads run together; the request KV cache dedupes shared roster lookups.
  const [marks, attendance, announcements, student, insights, rank] = await Promise.all([
    listLinkedContactMarks(kv, userId, activeStudentId),
    listLinkedContactAttendance(kv, userId, activeStudentId, { limit: 30 }),
    listParentInbox(kv, userId, activeStudentId),
    getStudent(kv, activeStudentId),
    getStudentInsights(kv, activeStudentId),
    computeClassRank(kv, activeStudentId),
  ]);

  const publishedScores =
    marks.ok && marks.subjects
      ? marks.subjects.filter((s) => s.status === 'published' && s.score != null).map((s) => s.score!)
      : [];
  const marksPct =
    publishedScores.length > 0
      ? Math.round(publishedScores.reduce((sum, s) => sum + s, 0) / publishedScores.length)
      : null;

  const attendancePct =
    attendance.ok && attendance.items ? computeAttendancePct(attendance.items) : null;

  const subjectPerformance: DashboardChartPoint[] =
    marks.ok && marks.subjects
      ? marks.subjects
          .filter((s) => s.status === 'published' && s.score != null)
          .slice(0, 5)
          .map((s) => ({ label: s.subject_name.split(' ')[0] ?? s.subject_name, value: s.score! }))
      : [];

  const [published, todayAttendance] = student
    ? await Promise.all([
        childPublishedMarks(kv, student),
        getTodayStatusForStudent(kv, student),
      ])
    : [[] as PublishedMark[], { status: 'unmarked' as AttendanceStatus, late_at: null, half_leave: null }];

  // F21 AC4 — latest 3 from the same list the inbox shows (teacher + school notices).
  const announcementItems: DashboardAnnouncementItem[] = announcements.ok
    ? announcements.items.slice(0, 3).map((a) => ({
        id: a.id,
        body: a.body.trim() || a.title,
        published_at: a.published_at,
        type: a.announcement_type,
      }))
    : [];


  return {
    greeting_subtext_ml: 'പഠനം ഇന്ന്, വിജയം നാളെ',
    briefing: {
      today_attendance: todayAttendance.status,
      today_late_at: todayAttendance.late_at,
      today_half_leave: todayAttendance.half_leave,
      latest_exam: latestExamTotal(published),
    },
    stats: [
      {
        id: 'marks',
        value: marksPct != null ? `${marksPct}%` : '—',
        subtext: marksSubtext(marksPct),
      },
      {
        id: 'attendance',
        value: attendancePct != null ? `${attendancePct}%` : '—',
        subtext: attendanceSubtext(attendancePct),
      },
      {
        id: 'study_hours',
        value: formatStudyHours(insights.study_hours_today),
        subtext: studyHoursSubtext(insights.study_hours_today),
      },
    ],
    subject_performance: subjectPerformance,
    recent_tests: recentTestPoints(published),
    rank,
    activities: insights.activities,
    announcements: announcementItems,
  };
}

export async function getDashboardForStudent(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null | undefined,
) {
  if (!activeStudentId) return { ok: false as const, code: 'NOT_SET' as const };
  const view = await linkedContactStudentView(kv, userId, activeStudentId);
  if (!view.ok) return { ok: false as const, code: view.code };
  const dashboard = await buildLinkedContactDashboard(kv, userId, activeStudentId);
  return {
    ok: true as const,
    student: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name,
    },
    ...dashboard,
  };
}
