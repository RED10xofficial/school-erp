import { apiFetch } from './http';

/** 1 = Monday … 7 = Sunday. */
export type Lesson = {
  day: number;
  start: string;
  end: string;
  subject_name: string;
  teacher_name: string | null;
  class_name: string;
  division_name: string;
};

/** F40 — a lesson this week that another teacher takes. */
export type LessonChange = {
  date: string;
  start: string;
  end: string;
  subject_name: string;
  teacher_name: string;
  substitute_name: string;
};

/** `changes` only for parents. */
export type Timetable = { days: number[]; lessons: Lesson[]; changes?: LessonChange[] };

export function getChildTimetableMobile(token: string) {
  return apiFetch('/v1/linked-contact/timetable', { method: 'GET' }, token);
}

export function getTeacherTimetableMobile(token: string) {
  return apiFetch('/v1/teacher/timetable', { method: 'GET' }, token);
}
