import { listLinkedContactAnnouncements } from '../announcements/announce-store';
import {
  getTodayStatusForStudent,
  listLinkedContactAttendance,
  type AttendanceStatus,
} from '../attendance/attendance-store';
import { listLinkedContactMarks } from '../marks/marks-store';
import type { MarksEntryRecord } from '../marks/marks-store';
import {
  getStudent,
  getSubject,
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

const P = { entry: 'marks:entry:' };

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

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

function computeAttendancePct(items: Array<{ status: string }>): number | null {
  const marked = items.filter((i) => i.status !== 'unmarked');
  if (marked.length === 0) return null;
  const present = marked.filter((i) => i.status === 'present').length;
  return Math.round((present / marked.length) * 100);
}

function studentInAssignment(student: StudentRecord, assignment: TeachingAssignmentRecord) {
  return student.class_id === assignment.class_id && student.division_id === assignment.division_id;
}

function inferAnnouncementType(title: string, body: string): 'general' | 'marks' {
  const hay = `${title} ${body}`.toLowerCase();
  if (/\b(marks?|score|exam|result|grade|assessment)\b/.test(hay)) return 'marks';
  return 'general';
}

async function latestPublishedExamTotal(
  kv: KVNamespace,
  student: StudentRecord,
  studentId: string,
): Promise<{ label: string; total: number } | null> {
  const assignments = (await listTeachingAssignments(kv)).filter(
    (a) => isActiveAssignment(a) && studentInAssignment(student, a),
  );

  const rows: Array<{ score: number; published_at: string }> = [];
  for (const a of assignments) {
    const entry = await getJson<MarksEntryRecord>(kv, `${P.entry}${a.id}:${studentId}`);
    if (entry?.status === 'published' && entry.score != null && entry.published_at) {
      rows.push({ score: entry.score, published_at: entry.published_at });
    }
  }
  if (rows.length === 0) return null;

  rows.sort((a, b) => b.published_at.localeCompare(a.published_at));
  const latestAt = rows[0]!.published_at;
  const batch = rows.filter((r) => r.published_at === latestAt);
  const total = batch.reduce((sum, r) => sum + r.score, 0);
  return { label: 'Latest exam', total };
}

async function recentPublishedTests(
  kv: KVNamespace,
  student: StudentRecord,
  studentId: string,
): Promise<DashboardChartPoint[]> {
  type Entry = {
    score: number | null;
    status: string;
    published_at: string | null;
  };

  const assignments = (await listTeachingAssignments(kv)).filter(
    (a) => isActiveAssignment(a) && studentInAssignment(student, a),
  );

  const rows: Array<{ label: string; value: number; published_at: string }> = [];
  for (const a of assignments) {
    const entry = await getJson<Entry>(kv, `${P.entry}${a.id}:${studentId}`);
    if (entry?.status !== 'published' || entry.score == null || !entry.published_at) continue;
    const subject = await getSubject(kv, a.subject_id);
    rows.push({
      label: subject?.name ?? 'Test',
      value: entry.score,
      published_at: entry.published_at,
    });
  }

  rows.sort((a, b) => b.published_at.localeCompare(a.published_at));
  return rows.slice(0, 3).map((row, i) => ({
    label: `Test ${i + 1}`,
    value: row.value,
  }));
}

export async function buildLinkedContactDashboard(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string,
): Promise<DashboardPayload> {
  const marks = await listLinkedContactMarks(kv, userId, activeStudentId);
  const attendance = await listLinkedContactAttendance(kv, userId, activeStudentId, { limit: 30 });
  const announcements = await listLinkedContactAnnouncements(kv, userId, activeStudentId);
  const student = await getStudent(kv, activeStudentId);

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

  const recentTests =
    student != null ? await recentPublishedTests(kv, student, activeStudentId) : [];

  const todayAttendance: AttendanceStatus =
    student != null ? await getTodayStatusForStudent(kv, student) : 'unmarked';

  const latestExam =
    student != null
      ? await latestPublishedExamTotal(kv, student, activeStudentId)
      : null;

  const announcementItems: DashboardAnnouncementItem[] =
    announcements.ok && announcements.data
      ? announcements.data
          .slice()
          .sort((a, b) => b.published_at.localeCompare(a.published_at))
          .slice(0, 3)
          .map((a) => ({
            id: a.id,
            body: a.body.trim() || a.title,
            published_at: a.published_at,
            type: inferAnnouncementType(a.title, a.body),
          }))
      : [];

  const insights = await getStudentInsights(kv, activeStudentId);
  const rank = await computeClassRank(kv, activeStudentId);

  return {
    greeting_subtext_ml: 'പഠനം ഇന്ന്, വിജയം നാളെ',
    briefing: {
      today_attendance: todayAttendance,
      latest_exam: latestExam,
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
    recent_tests: recentTests,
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
