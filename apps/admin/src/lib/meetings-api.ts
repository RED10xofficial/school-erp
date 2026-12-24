import { request } from './request';

export type MeetingInput = {
  title: string;
  date: string;
  start: string;
  end: string;
  slot_minutes: number;
  division_ids: string[];
};
export type Meeting = MeetingInput & { id: string; status: 'open' | 'cancelled' };
/** `over`: the end time has passed, by the school's clock. */
export type MeetingRow = Meeting & { booked: number; over: boolean };

export type MeetingDetail = Meeting & {
  slots_per_teacher: number;
  students: number;
  students_booked: number;
  teachers: {
    teacher_id: string;
    name: string;
    class_labels: string[];
    /** `attended` is null until the teacher records it. */
    bookings: { time: string; student_name: string; class_label: string; attended: boolean | null }[];
  }[];
};

const BASE = '/v1/admin/meetings';
const path = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

export const meetingsApi = {
  list: () => request<{ data: MeetingRow[] }>(BASE),
  get: (id: string) => request<MeetingDetail>(path(id)),
  save: (input: MeetingInput, id?: string) =>
    request<{ id: string }>(id ? path(id) : BASE, id ? 'PUT' : 'POST', input),
  /** Removes a meeting without bookings; one with bookings is kept as cancelled. */
  cancel: (id: string) => request<{ removed: boolean }>(path(id), 'DELETE'),
};

export function meetingDate(date: string, language: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(language, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** How many appointments fit, as the server counts them. */
export function slotCount(start: string, end: string, minutes: number) {
  const at = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return start && end ? Math.max(0, Math.floor((at(end) - at(start)) / minutes)) : 0;
}
