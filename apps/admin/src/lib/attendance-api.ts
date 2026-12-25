import type { ApiError } from './auth-api';
import { request as call } from './request';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, { credentials: 'include', ...init });
  const body = (await res.json()) as T & ApiError;
  if (!res.ok) return { ok: false, status: res.status, body };
  return { ok: true, body };
}

function jsonHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json' };
}

export type AttendanceStatus = 'present' | 'absent' | 'leave' | 'unmarked';
export type AttendanceMarkStatus = 'present' | 'absent' | 'leave';

export type AdminAttendanceDay = {
  date: string;
  class_division: { division_id: string; class_name: string; division_name: string };
  students: Array<{
    student_id: string;
    display_name: string;
    status: AttendanceStatus;
    late_at: string | null;
    /** Leave for half of the day (F49). */
    half_leave: 'morning' | 'afternoon' | null;
    last_changed_by: 'class_teacher' | 'substitute' | 'admin' | 'system' | null;
    editable: boolean;
  }>;
};

export type AttendanceOverrideResult = {
  student_id: string;
  date: string;
  status: AttendanceMarkStatus;
  audit_id: string;
};

export type AdminStudentAttendanceHistory = {
  student: {
    student_id: string;
    display_name: string;
    admission_no: string;
    division_id: string;
    class_name: string;
    division_name: string;
  };
  from: string;
  to: string;
  items: Array<{
    date: string;
    status: AttendanceStatus;
    late_at: string | null;
    /** Leave for half of the day (F49). */
    half_leave: 'morning' | 'afternoon' | null;
    last_changed_by: 'class_teacher' | 'substitute' | 'admin' | 'system' | null;
    editable: boolean;
  }>;
};

export type AdminDivisionAttendanceRange = {
  class_division: { division_id: string; class_name: string; division_name: string };
  from: string;
  to: string;
  dates: string[];
  students: Array<{ student_id: string; display_name: string }>;
  cells: Array<{
    date: string;
    student_id: string;
    status: AttendanceStatus;
    late_at: string | null;
    /** Leave for half of the day (F49). */
    half_leave: 'morning' | 'afternoon' | null;
    last_changed_by: 'class_teacher' | 'substitute' | 'admin' | 'system' | null;
    editable: boolean;
  }>;
};

export type AdminSchoolAttendanceDay = {
  date: string;
  groups: Array<{
    division_id: string;
    class_name: string;
    division_name: string;
    students: AdminAttendanceDay['students'];
  }>;
};

export type AdminSchoolAttendanceRange = {
  from: string;
  to: string;
  dates: string[];
  groups: Array<{
    division_id: string;
    class_name: string;
    division_name: string;
    students: Array<{ student_id: string; display_name: string }>;
    cells: AdminDivisionAttendanceRange['cells'];
  }>;
};

/** `limit` null: the warning is off. */
export type LowAttendance = {
  limit: number | null;
  since: string;
  min_days: number;
  students: {
    student_id: string;
    name: string;
    admission_no: string;
    class_name: string;
    division_name: string;
    present: number;
    marked: number;
    percent: number;
  }[];
};

export const attendanceApi = {
  getLow: () => call<LowAttendance>('/v1/admin/attendance/low'),
  setLowLimit: (limit: number | null) => call<LowAttendance>('/v1/admin/attendance/low', 'PUT', { limit }),
  getSchoolDay: (date: string) =>
    request<AdminSchoolAttendanceDay>(
      `/v1/admin/attendance?date=${encodeURIComponent(date)}`,
    ),
  getSchoolRange: (opts: { from?: string; to?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (opts.from) params.set('from', opts.from);
    if (opts.to) params.set('to', opts.to);
    if (opts.limit) params.set('limit', String(opts.limit));
    const query = params.toString();
    return request<AdminSchoolAttendanceRange>(
      `/v1/admin/attendance${query ? `?${query}` : ''}`,
    );
  },
  getStudentHistory: (studentId: string, opts: { from?: string; to?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (opts.from) params.set('from', opts.from);
    if (opts.to) params.set('to', opts.to);
    if (opts.limit) params.set('limit', String(opts.limit));
    const query = params.toString();
    return request<AdminStudentAttendanceHistory>(
      `/v1/admin/attendance/students/${encodeURIComponent(studentId)}${query ? `?${query}` : ''}`,
    );
  },
  getDivisionRange: (divisionId: string, opts: { from?: string; to?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (opts.from) params.set('from', opts.from);
    if (opts.to) params.set('to', opts.to);
    if (opts.limit) params.set('limit', String(opts.limit));
    const query = params.toString();
    return request<AdminDivisionAttendanceRange>(
      `/v1/admin/attendance/divisions/${encodeURIComponent(divisionId)}${query ? `?${query}` : ''}`,
    );
  },
  getDay: (divisionId: string, date: string) =>
    request<AdminAttendanceDay>(
      `/v1/admin/attendance?division_id=${encodeURIComponent(divisionId)}&date=${encodeURIComponent(date)}`,
    ),
  override: (body: {
    student_id: string;
    division_id: string;
    date: string;
    status: AttendanceMarkStatus;
    /** HH:MM the child arrived; null when not late. */
    late_at: string | null;
    reason?: string;
  }) =>
    request<AttendanceOverrideResult>('/v1/admin/attendance/override', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
};

export function apiErrorMessage(body: ApiError, fallback: string) {
  return body.error?.message ?? fallback;
}
