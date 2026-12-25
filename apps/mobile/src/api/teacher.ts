import { apiFetch } from './http';
import type { DashboardChartPoint } from './parent';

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
  /** The teacher on leave whose lesson this is (F40). */
  instead_of?: string;
};

export type TeacherDashboardAnnouncement = {
  id: string;
  title: string;
  body: string;
  published_at: string;
};

export type TeacherDashboard = {
  teacher: { display_name: string; role_label: string };
  active_division_id: string;
  classes: TeacherClassOption[];
  overview: TeacherOverviewStat[];
  attendance_summary: TeacherAttendanceSummary;
  subject_performance: DashboardChartPoint[];
  recent_assessments: DashboardChartPoint[];
  students_attention: TeacherAttentionStudent[];
  schedule: TeacherScheduleItem[];
  announcements: TeacherDashboardAnnouncement[];
};


export async function getTeacherDashboardMobile(token: string, divisionId?: string) {
  const qs = divisionId ? `?division_id=${encodeURIComponent(divisionId)}` : '';
  return apiFetch(`/v1/teacher/dashboard${qs}`, { method: 'GET' }, token);
}
