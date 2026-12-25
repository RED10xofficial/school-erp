import { apiFetch } from './http';

export type LinkedChildSummary = {
  student_id: string;
  display_name: string;
  class_name: string;
  division_name: string;
};

export type LinkedChildrenPage = {
  items: LinkedChildSummary[];
  total_active: number;
  search_enabled: boolean;
  next_cursor: string | null;
};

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
  today_attendance: 'present' | 'absent' | 'leave' | 'unmarked';
  /** HH:MM when the child came late today. */
  today_late_at: string | null;
  /** Leave for half of today (F49). */
  today_half_leave: 'morning' | 'afternoon' | null;
  latest_exam: { label: string; total: number } | null;
};

export type DashboardShell = {
  student: LinkedChildSummary;
  greeting_subtext_ml: string;
  briefing: DashboardBriefing;
  stats: DashboardStatCard[];
  subject_performance: DashboardChartPoint[];
  recent_tests: DashboardChartPoint[];
  rank: DashboardRank;
  activities: DashboardActivity[];
  announcements: DashboardAnnouncementItem[];
};

export async function listChildrenMobile(token: string, q?: string, cursor?: string) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (cursor) params.set('cursor', cursor);
  const qs = params.toString();
  return apiFetch(`/v1/linked-contact/children${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

export async function setActiveChildMobile(token: string, studentId: string) {
  return apiFetch(
    '/v1/me/active-child',
    { method: 'PUT', body: JSON.stringify({ student_id: studentId }) },
    token,
  );
}

export async function getDashboardMobile(token: string) {
  return apiFetch('/v1/linked-contact/dashboard', { method: 'GET' }, token);
}
