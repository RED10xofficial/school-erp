import type { AttendanceStatus } from './attendance';
import { apiFetch } from './http';

export const LEAVE_TYPES = ['casual', 'sick', 'other'] as const;
export type StaffLeaveType = (typeof LEAVE_TYPES)[number];

export type StaffLeaveInput = { type: StaffLeaveType; start: string; end: string; reason: string };

export type OwnLeave = StaffLeaveInput & {
  id: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  /** What the office wrote with its answer. */
  note: string;
  /** School days, without holidays and weekly days off. */
  days: number;
  can_withdraw: boolean;
};

export type OwnLeaveList = {
  /** By the school's clock. */
  today: string;
  max_days: number;
  /** School days this school year; `allowed` null means no limit. */
  balances: { type: StaffLeaveType; allowed: number | null; taken: number; waiting: number }[];
  data: OwnLeave[];
};

/** A lesson, or the attendance of a class, taken for a teacher on leave. */
export type Cover = {
  date: string;
  key: string;
  kind: 'lesson' | 'register';
  division_id: string;
  class_label: string;
  start: string;
  end: string;
  subject_name: string;
  absent_name: string;
};

export type CoverList = { today: string; data: Cover[] };

export type CoverClass = {
  today: string;
  class_label: string;
  /** This teacher keeps the attendance today. */
  register: boolean;
  students: { student_id: string; name: string; status: AttendanceStatus; late_at: string | null; half_leave: 'morning' | 'afternoon' | null }[];
};

const LEAVE = '/v1/teacher/staff-leave';
const COVERS = '/v1/teacher/covers';

export function getOwnLeaveMobile(token: string) {
  return apiFetch(LEAVE, { method: 'GET' }, token);
}

export function applyForLeaveMobile(token: string, input: StaffLeaveInput) {
  return apiFetch(LEAVE, { method: 'POST', body: JSON.stringify(input) }, token);
}

export function withdrawLeaveMobile(token: string, id: string) {
  return apiFetch(`${LEAVE}/${encodeURIComponent(id)}/withdraw`, { method: 'POST' }, token);
}

export function getCoversMobile(token: string) {
  return apiFetch(COVERS, { method: 'GET' }, token);
}

export function getCoverClassMobile(token: string, divisionId: string) {
  return apiFetch(`${COVERS}/${encodeURIComponent(divisionId)}`, { method: 'GET' }, token);
}
