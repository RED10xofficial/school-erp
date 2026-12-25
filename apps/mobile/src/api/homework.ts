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

/** `seen` and `done` count students; done counts as seen too. */
export type TeacherHomework = HomeworkInput & { files?: FileRef[]; id: string; seen: number; done: number };
export type TeacherHomeworkPage = { students: number; data: TeacherHomework[] };

export type ChildHomework = HomeworkInput & {
  files?: FileRef[];
  id: string;
  subject_name: string;
  status: HomeworkMark | null;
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

export function listChildHomeworkMobile(token: string) {
  return apiFetch(PARENT, { method: 'GET' }, token);
}

export function markHomeworkMobile(token: string, id: string, status: HomeworkMark) {
  return apiFetch(`${PARENT}/${path(id)}`, { method: 'PUT', body: JSON.stringify({ status }) }, token);
}
