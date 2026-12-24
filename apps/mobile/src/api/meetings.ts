import { apiFetch } from './http';

export type MeetingSummary = {
  id: string;
  title: string;
  date: string;
  start: string;
  end: string;
  slot_minutes: number;
  status: 'open' | 'cancelled';
  /** The end time has passed, by the school's clock. */
  over: boolean;
};

/** `attended` is null until the teacher records it. */
export type Outcome = { attended: boolean | null; note: string; actions: string };

export type ChildMeetingTeacher = {
  teacher_id: string;
  name: string;
  subjects: string[];
  class_teacher: boolean;
  /** False when the teacher no longer teaches this class. */
  available: boolean;
  can_change: boolean;
  booking: (Outcome & { time: string }) | null;
  free: string[];
};
export type ChildMeeting = MeetingSummary & { teachers: ChildMeetingTeacher[] };

export type TeacherMeeting = MeetingSummary & { slots: number; booked: number };
export type TeacherBooking = Outcome & {
  time: string;
  student_id: string;
  student_name: string;
  class_label: string;
  /** The teacher can record who came from this moment. */
  started: boolean;
};
export type TeacherMeetingDetail = MeetingSummary & { slots: { time: string; booking: TeacherBooking | null }[] };
export type OutcomeInput = { student_id: string; attended: boolean; note: string; actions: string };

const PARENT = '/v1/linked-contact/meetings';
const TEACHER = '/v1/teacher/meetings';
const id = encodeURIComponent;

export function listChildMeetingsMobile(token: string) {
  return apiFetch(PARENT, { method: 'GET' }, token);
}

export function bookMeetingMobile(token: string, meetingId: string, teacherId: string, time: string) {
  return apiFetch(
    `${PARENT}/${id(meetingId)}/teachers/${id(teacherId)}`,
    { method: 'PUT', body: JSON.stringify({ time }) },
    token,
  );
}

export function cancelBookingMobile(token: string, meetingId: string, teacherId: string) {
  return apiFetch(`${PARENT}/${id(meetingId)}/teachers/${id(teacherId)}`, { method: 'DELETE' }, token);
}

export function listTeacherMeetingsMobile(token: string) {
  return apiFetch(TEACHER, { method: 'GET' }, token);
}

export function getTeacherMeetingMobile(token: string, meetingId: string) {
  return apiFetch(`${TEACHER}/${id(meetingId)}`, { method: 'GET' }, token);
}

export function recordOutcomeMobile(token: string, meetingId: string, time: string, input: OutcomeInput) {
  return apiFetch(
    `${TEACHER}/${id(meetingId)}/slots/${id(time)}`,
    { method: 'PUT', body: JSON.stringify(input) },
    token,
  );
}
