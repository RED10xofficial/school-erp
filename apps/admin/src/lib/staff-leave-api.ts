import { request } from './request';

export const LEAVE_TYPES = ['casual', 'sick', 'other'] as const;
export type StaffLeaveType = (typeof LEAVE_TYPES)[number];
/** School days per school year; null means no limit. */
export type Allowances = Record<StaffLeaveType, number | null>;

export type LeaveInput = { type: StaffLeaveType; start: string; end: string; reason: string };

export type StaffLeave = LeaveInput & {
  id: string;
  teacher_id: string;
  teacher_name: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  note: string;
  by_office: boolean;
  /** School days, without holidays and weekly days off. */
  days: number;
  /** Only for waiting leave: what this teacher has taken of this kind in the school year. */
  balance: { allowed: number | null; taken: number; waiting: number } | null;
};

export type StaffLeaveList = {
  today: string;
  max_days: number;
  allowances: Allowances;
  teachers: { id: string; name: string }[];
  data: StaffLeave[];
};

export type CoverItem = {
  key: string;
  kind: 'lesson' | 'register';
  class_label: string;
  start: string;
  end: string;
  subject_name: string;
  absent_name: string;
  substitute_id: string | null;
  substitute_name: string | null;
  clash: boolean;
  /** Best choice first. */
  options: { teacher_id: string; name: string; lessons: number; teaches_class: boolean }[];
};

export type CoverPlan = {
  today: string;
  date: string;
  last_date: string;
  school_day: boolean;
  away: { teacher_id: string; name: string; end: string }[];
  items: CoverItem[];
};

const LEAVE = '/v1/admin/staff-leave';
const PLAN = '/v1/admin/substitutes';
const id = encodeURIComponent;

export const staffLeaveApi = {
  list: () => request<StaffLeaveList>(LEAVE),
  /** Written down by the office: approved at once. */
  record: (body: LeaveInput & { teacher_id: string }) => request<{ id: string }>(LEAVE, 'POST', body),
  decide: (leaveId: string, approve: boolean, note: string) =>
    request<{ ok: true }>(`${LEAVE}/${id(leaveId)}/decide`, 'POST', { approve, note }),
  end: (leaveId: string) => request<{ ok: true }>(`${LEAVE}/${id(leaveId)}/end`, 'POST'),
  saveAllowances: (body: Allowances) => request<Allowances>(`${LEAVE}/settings`, 'PUT', body),
  plan: (date?: string) => request<CoverPlan>(date ? `${PLAN}?date=${id(date)}` : PLAN),
  pick: (date: string, key: string, teacher_id: string | null) =>
    request<CoverPlan>(PLAN, 'PUT', { date, key, teacher_id }),
};

const KNOWN_ERRORS = ['BAD_DATE', 'NO_SCHOOL_DAY', 'OVERLAP', 'CLOSED', 'NOT_FREE', 'NOT_FOUND'];

/** Key of the message for a refused save. */
export const saveError = (code?: string) =>
  `admin.staffLeave.error.${code && KNOWN_ERRORS.includes(code) ? code : 'save'}`;
