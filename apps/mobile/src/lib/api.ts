// ponytail: EXPO_PUBLIC_API_URL for physical device; see credential.md
import { resolveApiBase } from './api-base';

const API_BASE = resolveApiBase();

export type ActiveMode = 'Admin' | 'Teacher' | 'LinkedContact';

export type MeUser = {
  id: string;
  email: string;
  display_name: string;
  roles: string[];
  active_mode?: ActiveMode | null;
  active_student_id?: string | null;
};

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
  room: string;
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

export type TeacherAttendanceSheet = {
  date: string;
  class_division: { division_id: string; class_name: string; division_name: string };
  submitted: boolean;
  class_teacher_assigned?: boolean;
  students: Array<{
    student_id: string;
    display_name: string;
    status: AttendanceStatus;
    editable: boolean;
  }>;
};

export type LinkedContactAttendancePage = {
  student: LinkedChildSummary;
  items: Array<{ date: string; status: AttendanceStatus; label: string }>;
  next_cursor: string | null;
};

export type LinkedContactAttendanceMonthPage = {
  student: LinkedChildSummary;
  month: string;
  items: Array<{ date: string; status: AttendanceStatus; label: string }>;
};

export type AttendanceMarkStatus = 'present' | 'absent' | 'leave';
export type AttendanceStatus = AttendanceMarkStatus | 'unmarked';

export type MeResponse = {
  user: MeUser;
  requires_mode_selection: boolean;
  available_modes: ActiveMode[];
};

type ApiError = { error?: { code?: string; message?: string } };

type ApiBody = ApiError &
  Partial<MeResponse> & { access_token?: string; active_mode?: ActiveMode; user?: MeUser };

const FETCH_MS = 12_000;

async function apiFetch(path: string, init: RequestInit, token?: string | null) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_MS);
  const headers = new Headers(init.headers);
  headers.set('X-Client', 'mobile');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers, signal: controller.signal });
  } catch {
    clearTimeout(timeout);
    return {
      ok: false,
      status: 0,
      body: {
        error: {
          code: 'NETWORK_ERROR',
          message: `Cannot reach API at ${API_BASE}. Start the API (pnpm dev) and check credential.md.`,
        },
      } as ApiBody,
    };
  }
  clearTimeout(timeout);

  const text = await res.text();
  let body: ApiBody = {};
  if (text) {
    try {
      body = JSON.parse(text) as ApiBody;
    } catch {
      body = { error: { code: 'INVALID_RESPONSE', message: text.slice(0, 120) } };
    }
  }
  return { ok: res.ok, status: res.status, body };
}

export async function loginMobile(identifier: string, password: string) {
  return apiFetch('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
}

export async function logoutMobile(token: string) {
  return apiFetch('/v1/auth/logout', { method: 'POST' }, token);
}

export async function getMeMobile(token: string) {
  return apiFetch('/v1/me', { method: 'GET' }, token);
}

export async function postModeMobile(token: string, mode: 'Teacher' | 'LinkedContact') {
  return apiFetch(
    '/v1/mode',
    { method: 'POST', body: JSON.stringify({ mode }) },
    token,
  );
}

export async function forgotPasswordMobile(identifier: string) {
  return apiFetch('/v1/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ identifier }),
  });
}

export async function resetPasswordMobile(token: string, password: string) {
  return apiFetch('/v1/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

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

export async function getTeacherDashboardMobile(token: string, divisionId?: string) {
  const qs = divisionId ? `?division_id=${encodeURIComponent(divisionId)}` : '';
  return apiFetch(`/v1/teacher/dashboard${qs}`, { method: 'GET' }, token);
}

export async function getTeacherAttendanceMobile(token: string, date: string) {
  return apiFetch(`/v1/teacher/attendance?date=${encodeURIComponent(date)}`, { method: 'GET' }, token);
}

export async function putTeacherAttendanceMobile(
  token: string,
  body: { date: string; marks: Array<{ student_id: string; status: AttendanceMarkStatus }> },
) {
  return apiFetch('/v1/teacher/attendance', { method: 'PUT', body: JSON.stringify(body) }, token);
}

export async function patchTeacherAttendanceMobile(
  token: string,
  studentId: string,
  body: { date: string; status: AttendanceMarkStatus },
) {
  return apiFetch(
    `/v1/teacher/attendance/${encodeURIComponent(studentId)}`,
    { method: 'PATCH', body: JSON.stringify(body) },
    token,
  );
}

export async function getLinkedContactAttendanceMobile(token: string) {
  return apiFetch('/v1/linked-contact/attendance', { method: 'GET' }, token);
}

export async function getLinkedContactAttendanceMonthMobile(token: string, month: string) {
  return apiFetch(
    `/v1/linked-contact/attendance?month=${encodeURIComponent(month)}`,
    { method: 'GET' },
    token,
  );
}

export type ChatThread = {
  id: string;
  student_id: string;
  subject_id: string;
  subject_name?: string;
  student_display_name?: string;
  can_write: boolean;
  last_message_at: string | null;
  created_at: string;
};

export type ChatMessage = {
  id: string;
  thread_id: string;
  sender_user_id: string;
  sender_role: 'SubjectTeacher' | 'LinkedContact';
  body: string;
  created_at: string;
};

export type ChatThreadPage = {
  data: ChatThread[];
  next_cursor: string | null;
};

export type ChatMessagePage = {
  data: ChatMessage[];
  next_cursor: string | null;
};

export async function listChatThreadsMobile(token: string) {
  return apiFetch('/v1/chat/threads', { method: 'GET' }, token);
}

export async function getChatThreadMobile(token: string, threadId: string) {
  return apiFetch(`/v1/chat/threads/${encodeURIComponent(threadId)}`, { method: 'GET' }, token);
}

export async function listChatMessagesMobile(token: string, threadId: string) {
  return apiFetch(
    `/v1/chat/threads/${encodeURIComponent(threadId)}/messages`,
    { method: 'GET' },
    token,
  );
}

export async function sendChatMessageMobile(token: string, threadId: string, body: string) {
  return apiFetch(
    `/v1/chat/threads/${encodeURIComponent(threadId)}/messages`,
    { method: 'POST', body: JSON.stringify({ body }) },
    token,
  );
}

export type ChatTarget = {
  student_id: string;
  subject_id: string;
  subject_name: string;
  teacher_id: string;
  teacher_name: string;
  thread_id: string | null;
};

export type ChatTargetsPage = {
  class_teacher: ChatTarget | null;
  subject_teachers: ChatTarget[];
};

export async function listLinkedContactChatTargetsMobile(token: string) {
  return apiFetch('/v1/linked-contact/chat/targets', { method: 'GET' }, token);
}

export async function ensureChatThreadMobile(
  token: string,
  input: { student_id: string; subject_id: string },
) {
  return apiFetch('/v1/chat/threads', {
    method: 'POST',
    body: JSON.stringify(input),
  }, token);
}

export type AnnouncementSummary = {
  id: string;
  title: string;
  body: string;
  published_at: string;
  scope: string;
  class_id: string;
  division_id: string;
  author_display_name: string;
};

export type TeacherAnnouncementPage = {
  class_id: string;
  division_id: string;
  data: AnnouncementSummary[];
  next_cursor: string | null;
};

export type AdminAnnouncementInboxSummary = {
  id: string;
  title: string;
  body: string;
  published_at: string;
  audience: string;
  author_display_name?: string;
};

export type TeacherAnnouncementInboxPage = {
  data: AdminAnnouncementInboxSummary[];
  next_cursor: string | null;
};

export type TeacherAnnouncementCreateResult = {
  announcement: AnnouncementSummary;
  delivered_count: number;
  skipped_count: number;
};

export type LinkedContactAnnouncementPage = {
  student: LinkedChildSummary;
  data: AnnouncementSummary[];
  next_cursor: string | null;
};

export async function listTeacherAnnouncementsMobile(token: string) {
  return apiFetch('/v1/teacher/announcements', { method: 'GET' }, token);
}

export async function listTeacherAnnouncementInboxMobile(token: string) {
  return apiFetch('/v1/teacher/announcements/inbox', { method: 'GET' }, token);
}

export async function createTeacherAnnouncementMobile(
  token: string,
  payload: { title: string; body: string },
) {
  return apiFetch(
    '/v1/teacher/announcements',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export async function listLinkedContactAnnouncementsMobile(token: string) {
  return apiFetch('/v1/linked-contact/announcements', { method: 'GET' }, token);
}

export type ChildServiceState = 'none' | 'enrolled' | 'waitlisted';

export type LinkedContactServiceOffer = {
  id: string;
  title: string;
  description: string | null;
  capacity: number;
  status: 'open' | 'closed';
  enrolled_count: number;
  waitlist_count: number;
  seats_remaining: number;
  child_state: ChildServiceState;
  waitlist_position: number | null;
  created_at: string;
  updated_at: string | null;
};

export async function listLinkedContactServicesMobile(token: string) {
  return apiFetch('/v1/linked-contact/services', { method: 'GET' }, token);
}

export async function optInLinkedContactServiceMobile(token: string, serviceId: string) {
  return apiFetch(
    `/v1/linked-contact/services/${serviceId}/opt-in`,
    { method: 'POST' },
    token,
  );
}

export type MarksStatus = 'draft' | 'published';

export type TeacherMarksAssignmentSummary = {
  assignment_id: string;
  class_id: string;
  division_id: string;
  subject_id: string;
  subject_name: string;
  draft_count: number;
  published_count: number;
};

export type TeacherMarksAssignmentPage = {
  data: TeacherMarksAssignmentSummary[];
};

export type MarksEntry = {
  student_id: string;
  assignment_id: string;
  score: number | null;
  feedback: string | null;
  status: MarksStatus;
  published_at: string | null;
  updated_at: string;
  student_display_name?: string;
};

export type TeacherMarksEntryPage = {
  assignment_id: string;
  class_id: string;
  division_id: string;
  subject_name: string;
  entries: MarksEntry[];
};

export type PublishMarksResult = {
  assignment_id: string;
  published_count: number;
  notified_count: number;
};

export type TeacherMarksClassOverview = {
  class_id: string;
  division_id: string;
  subjects: Array<{ subject_id: string; subject_name: string }>;
  students: Array<{
    student_id: string;
    display_name: string;
    cells: Array<{ subject_id: string; status: MarksStatus; score: number | null }>;
  }>;
};

export type LinkedContactMarksSubjectRow = {
  subject_id: string;
  subject_name: string;
  status: 'published' | 'not_published';
  score: number | null;
};

export type LinkedContactMarksPage = {
  student: LinkedChildSummary;
  subjects: LinkedContactMarksSubjectRow[];
};

export type LinkedContactMarkDetail = {
  student: LinkedChildSummary;
  subject_id: string;
  subject_name: string;
  score: number | null;
  feedback: string | null;
  status: 'published';
  published_at: string;
};

export async function listTeacherMarksAssignmentsMobile(token: string) {
  return apiFetch('/v1/teacher/marks/assignments', { method: 'GET' }, token);
}

export async function listTeacherMarksEntriesMobile(token: string, assignmentId: string) {
  return apiFetch(
    `/v1/teacher/marks/assignments/${encodeURIComponent(assignmentId)}/entries`,
    { method: 'GET' },
    token,
  );
}

export type DefinedExam = {
  id: string;
  name: string;
  sort_order: number;
  school_year: string;
};

export async function listTeacherDefinedExamsMobile(token: string) {
  return apiFetch('/v1/teacher/defined-exams', { method: 'GET' }, token);
}

export async function upsertTeacherMarksEntryMobile(
  token: string,
  assignmentId: string,
  studentId: string,
  payload: {
    score?: number | null;
    feedback?: string | null;
    defined_exam_id?: string | null;
  },
) {
  return apiFetch(
    `/v1/teacher/marks/assignments/${encodeURIComponent(assignmentId)}/entries/${encodeURIComponent(studentId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export async function publishTeacherMarksAssignmentMobile(
  token: string,
  assignmentId: string,
  payload?: { defined_exam_id: string | null },
) {
  return apiFetch(
    `/v1/teacher/marks/assignments/${encodeURIComponent(assignmentId)}/publish`,
    {
      method: 'POST',
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    },
    token,
  );
}

export type LinkedContactMarksExamSubject = {
  subject_id: string;
  subject_name: string;
  status: 'published' | 'not_published';
  score?: number;
};

export type LinkedContactMarksExamsPage = {
  student: { student_id: string; display_name: string; class_name: string; division_name: string };
  catalog: DefinedExam[];
  detail?: {
    defined_exam_id: string;
    name: string;
    subjects: LinkedContactMarksExamSubject[];
  };
  compare?: {
    exam_ids: string[];
    rows: Array<{
      subject_id: string;
      subject_name: string;
      cells: Array<{
        defined_exam_id: string;
        status: 'published' | 'not_published';
        score?: number;
      }>;
    }>;
  };
};

export async function getLinkedContactMarksExamsMobile(
  token: string,
  query?: { detail_exam_id?: string; exam_ids?: string[] },
) {
  const params = new URLSearchParams();
  if (query?.detail_exam_id) params.set('detail_exam_id', query.detail_exam_id);
  if (query?.exam_ids?.length) params.set('exam_ids', query.exam_ids.join(','));
  const qs = params.toString();
  return apiFetch(`/v1/linked-contact/marks/exams${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

export async function getTeacherMarksClassOverviewMobile(token: string) {
  return apiFetch('/v1/teacher/marks/class-overview', { method: 'GET' }, token);
}

export async function listLinkedContactMarksMobile(token: string) {
  return apiFetch('/v1/linked-contact/marks', { method: 'GET' }, token);
}

export async function getLinkedContactMarkDetailMobile(token: string, subjectId: string) {
  return apiFetch(
    `/v1/linked-contact/marks/${encodeURIComponent(subjectId)}`,
    { method: 'GET' },
    token,
  );
}

export type LeaveApplicationStatus = 'pending' | 'approved' | 'rejected';

export type LeaveApplication = {
  id: string;
  student_id: string;
  student_display_name: string;
  admission_no?: string;
  class_name: string;
  division_name: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: LeaveApplicationStatus;
  submitted_at: string;
  admin_override?: boolean;
};

export type LeaveApplicationPage = {
  data: LeaveApplication[];
};

export async function listLinkedContactLeaveApplicationsMobile(token: string) {
  return apiFetch('/v1/linked-contact/leave-applications', { method: 'GET' }, token);
}

export async function createLinkedContactLeaveApplicationMobile(
  token: string,
  payload: { start_date: string; end_date: string; reason: string },
) {
  return apiFetch('/v1/linked-contact/leave-applications', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, token);
}

export async function updateLinkedContactLeaveApplicationMobile(
  token: string,
  applicationId: string,
  payload: { start_date: string; end_date: string; reason: string },
) {
  return apiFetch(
    `/v1/linked-contact/leave-applications/${encodeURIComponent(applicationId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export async function deleteLinkedContactLeaveApplicationMobile(
  token: string,
  applicationId: string,
) {
  return apiFetch(
    `/v1/linked-contact/leave-applications/${encodeURIComponent(applicationId)}`,
    { method: 'DELETE' },
    token,
  );
}

export async function listTeacherLeaveApplicationsMobile(token: string) {
  return apiFetch('/v1/teacher/leave-applications?status=pending', { method: 'GET' }, token);
}

export async function decideTeacherLeaveApplicationMobile(
  token: string,
  applicationId: string,
  decision: 'approve' | 'reject',
) {
  return apiFetch(
    `/v1/teacher/leave-applications/${encodeURIComponent(applicationId)}/decision`,
    { method: 'POST', body: JSON.stringify({ decision }) },
    token,
  );
}

export type CalendarEvent = {
  id: string;
  title: string;
  body: string;
  start_date: string;
  end_date: string;
  scope: 'school' | 'class' | 'division';
  class_id: string | null;
  division_id: string | null;
  kind: 'event' | 'holiday';
  holiday_type: 'government' | 'school' | 'special' | null;
  recurrence: 'none' | 'weekly' | 'monthly' | 'yearly';
  recurrence_until: string | null;
  published: boolean;
  published_at: string | null;
  author_user_id: string;
  created_at: string;
};

export type TeacherCalendarNote = {
  id: string;
  teacher_id: string;
  date: string;
  note: string;
  created_at: string;
  updated_at: string;
};

export async function listLinkedContactCalendarEventsMobile(token: string) {
  return apiFetch('/v1/linked-contact/calendar/events', { method: 'GET' }, token);
}

export async function listTeacherCalendarEventsMobile(token: string) {
  return apiFetch('/v1/teacher/calendar/events', { method: 'GET' }, token);
}

export async function listTeacherCalendarNotesMobile(token: string) {
  return apiFetch('/v1/teacher/calendar/notes', { method: 'GET' }, token);
}

export async function createTeacherCalendarNoteMobile(
  token: string,
  payload: { date: string; note: string },
) {
  return apiFetch('/v1/teacher/calendar/notes', { method: 'POST', body: JSON.stringify(payload) }, token);
}

export async function deleteTeacherCalendarNoteMobile(token: string, noteId: string) {
  return apiFetch(`/v1/teacher/calendar/notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' }, token);
}
