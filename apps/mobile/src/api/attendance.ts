import { apiFetch } from './http';
import type { LinkedChildSummary } from './parent';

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
