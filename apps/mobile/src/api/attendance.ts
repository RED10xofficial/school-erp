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
    /** HH:MM the child arrived, when late (F36). */
    late_at: string | null;
    /** Leave for half of the day (F49). */
    half_leave: DayHalf | null;
    editable: boolean;
  }>;
};

export type DayHalf = 'morning' | 'afternoon';

export type LinkedContactAttendancePage = {
  student: LinkedChildSummary;
  items: Array<{ date: string; status: AttendanceStatus; late_at: string | null; half_leave: DayHalf | null; label: string }>;
  next_cursor: string | null;
};

export type LinkedContactAttendanceMonthPage = {
  student: LinkedChildSummary;
  month: string;
  items: Array<{ date: string; status: AttendanceStatus; late_at: string | null; half_leave: DayHalf | null; label: string }>;
};

export type AttendanceMarkStatus = 'present' | 'absent' | 'leave';
export type AttendanceStatus = AttendanceMarkStatus | 'unmarked';

/** `divisionId` only for a substitute (F40); without it, the teacher's own class. */
export async function getTeacherAttendanceMobile(token: string, date: string, divisionId?: string) {
  const division = divisionId ? `&division_id=${encodeURIComponent(divisionId)}` : '';
  return apiFetch(`/v1/teacher/attendance?date=${encodeURIComponent(date)}${division}`, { method: 'GET' }, token);
}

export async function putTeacherAttendanceMobile(
  token: string,
  body: { date: string; division_id?: string; marks: Array<{ student_id: string; status: AttendanceMarkStatus; late_at: string | null }> },
) {
  return apiFetch('/v1/teacher/attendance', { method: 'PUT', body: JSON.stringify(body) }, token);
}

export async function patchTeacherAttendanceMobile(
  token: string,
  studentId: string,
  body: { date: string; status: AttendanceMarkStatus; late_at: string | null },
) {
  return apiFetch(
    `/v1/teacher/attendance/${encodeURIComponent(studentId)}`,
    { method: 'PATCH', body: JSON.stringify(body) },
    token,
  );
}

/** Days since the school year started. */
type AttendanceCount = { present: number; marked: number; percent: number };
export type LowAttendance = AttendanceCount & { limit: number; since: string };
export type ClassLowAttendance = { students: (AttendanceCount & { student_id: string })[] };

/** `low` is null unless the child is below the school's limit. */
export async function getLinkedContactLowAttendanceMobile(token: string) {
  return apiFetch('/v1/linked-contact/attendance/low', { method: 'GET' }, token);
}

export async function getTeacherLowAttendanceMobile(token: string) {
  return apiFetch('/v1/teacher/attendance/low', { method: 'GET' }, token);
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
