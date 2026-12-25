import type { FileRef } from './files';
import { apiFetch } from './http';

export type HomeworkMark = 'seen' | 'done';

export type HomeworkClass = {
  assignment_id: string;
  class_name: string;
  division_name: string;
  subject_name: string;
};

export type HomeworkInput = { title: string; details: string; due_on: string };

export type SavedHomework = HomeworkInput & { files?: FileRef[]; id: string };
/** `seen`, `done`, `missed` and `notes` count students; done counts as seen too. */
export type TeacherHomework = SavedHomework & {
  seen: number;
  done: number;
  /** F52 — the teacher has written down who had not done it. */
  checked: boolean;
  missed: number;
  notes: number;
};
export type TeacherHomeworkPage = { students: number; data: TeacherHomework[] };

export type ChildHomework = HomeworkInput & {
  files?: FileRef[];
  id: string;
  subject_name: string;
  status: HomeworkMark | null;
  /** F52 — the teacher marked it as not done. */
  missed: boolean;
  /** F52 — the family's note to the teacher. */
  note: string | null;
};

export type HomeworkCheckChild = {
  student_id: string;
  name: string;
  /** What the family marked. */
  family: HomeworkMark | null;
  note: string | null;
  missed: boolean;
  /** Absent or on leave on the due date. */
  away: boolean;
};
export type HomeworkCheck = HomeworkInput & {
  files: FileRef[];
  id: string;
  /** From the due date on. */
  can_check: boolean;
  checked_at: string | null;
  children: HomeworkCheckChild[];
};

export type HomeworkMissed = {
  class_name: string;
  division_name: string;
  days: number;
  checked: number;
  children: {
    student_id: string;
    name: string;
    checked: number;
    missed: number;
    subjects: { name: string; count: number }[];
  }[];
};

const TEACHER = '/v1/teacher/homework';
const PARENT = '/v1/linked-contact/homework';
const path = (...parts: string[]) => parts.map(encodeURIComponent).join('/');

export function listHomeworkClassesMobile(token: string) {
  return apiFetch(TEACHER, { method: 'GET' }, token);
}

export function listTeacherHomeworkMobile(token: string, assignmentId: string) {
  return apiFetch(`${TEACHER}/${path(assignmentId)}`, { method: 'GET' }, token);
}

/** Creates homework, or changes it when `id` is given. */
export function saveHomeworkMobile(
  token: string,
  assignmentId: string,
  input: HomeworkInput & { file_ids: string[] },
  id?: string,
) {
  return apiFetch(
    `${TEACHER}/${id ? path(assignmentId, id) : path(assignmentId)}`,
    { method: id ? 'PUT' : 'POST', body: JSON.stringify(input) },
    token,
  );
}

export function deleteHomeworkMobile(token: string, assignmentId: string, id: string) {
  return apiFetch(`${TEACHER}/${path(assignmentId, id)}`, { method: 'DELETE' }, token);
}

export function getHomeworkCheckMobile(token: string, assignmentId: string, id: string) {
  return apiFetch(`${TEACHER}/${path(assignmentId, id)}/check`, { method: 'GET' }, token);
}

/** `missed` is everyone who has not done it. */
export function saveHomeworkCheckMobile(token: string, assignmentId: string, id: string, missed: string[]) {
  return apiFetch(
    `${TEACHER}/${path(assignmentId, id)}/check`,
    { method: 'PUT', body: JSON.stringify({ missed }) },
    token,
  );
}

/** For class teachers only. */
export function getHomeworkMissedMobile(token: string) {
  return apiFetch(`${TEACHER}-overview`, { method: 'GET' }, token);
}

/** Empty text removes the note. */
export function saveHomeworkNoteMobile(token: string, id: string, text: string) {
  return apiFetch(`${PARENT}/${path(id)}/note`, { method: 'PUT', body: JSON.stringify({ text }) }, token);
}

export function listChildHomeworkMobile(token: string) {
  return apiFetch(PARENT, { method: 'GET' }, token);
}

export function markHomeworkMobile(token: string, id: string, status: HomeworkMark) {
  return apiFetch(`${PARENT}/${path(id)}`, { method: 'PUT', body: JSON.stringify({ status }) }, token);
}
