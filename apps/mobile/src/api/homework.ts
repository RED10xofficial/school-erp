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

/** F59 — photos or a PDF of the finished work. */
export type HomeworkWork = { files: FileRef[]; sent_at: string };

/** `hand_in`: families are asked to send a photo of the work (F59). An older server does not send it. */
export type SavedHomework = HomeworkInput & { files?: FileRef[]; hand_in?: boolean; id: string };
/** `seen`, `done`, `missed` and `notes` count students; done counts as seen too. */
export type TeacherHomework = SavedHomework & {
  seen: number;
  done: number;
  /** F52 — the teacher has written down who had not done it. */
  checked: boolean;
  missed: number;
  notes: number;
  /** F59 — work sent, and how much of it has no comment yet. */
  handed_in?: number;
  uncommented?: number;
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
  /** F59 */
  can_hand_in?: boolean;
  work?: (HomeworkWork & { delete_on: string }) | null;
  comment?: string | null;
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
  /** F59 */
  work?: (HomeworkWork & { late: boolean }) | null;
  comment?: string | null;
  /** Handed in again after the comment. */
  again?: boolean;
};
export type HomeworkCheck = HomeworkInput & {
  files: FileRef[];
  id: string;
  /** From the due date on. */
  can_check: boolean;
  hand_in?: boolean;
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
  input: HomeworkInput & { file_ids: string[]; hand_in: boolean },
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

// --- Handing in, and study material (F59) ---

/** The whole new list of files. */
export function handInHomeworkMobile(token: string, id: string, files: string[]) {
  return apiFetch(`${PARENT}/${path(id)}/work`, { method: 'PUT', body: JSON.stringify({ files }) }, token);
}

export function takeBackHomeworkMobile(token: string, id: string) {
  return apiFetch(`${PARENT}/${path(id)}/work`, { method: 'DELETE' }, token);
}

/** `sentAt` is the work that was looked at. Empty text removes the comment. */
export function commentHomeworkMobile(
  token: string,
  place: { assignmentId: string; homeworkId: string; studentId: string },
  sentAt: string,
  text: string,
) {
  return apiFetch(
    `${TEACHER}/${path(place.assignmentId, place.homeworkId)}/children/${path(place.studentId)}/comment`,
    { method: 'PUT', body: JSON.stringify({ sent_at: sentAt, text }) },
    token,
  );
}

export type Material = { id: string; title: string; note: string; files: FileRef[]; added_at: string };
export type SubjectMaterials = { subject_id: string; subject_name: string; items: Material[] };

const MATERIALS = '/v1/teacher/materials';

export function listMaterialsMobile(token: string, assignmentId: string) {
  return apiFetch(`${MATERIALS}/${path(assignmentId)}`, { method: 'GET' }, token);
}

export function addMaterialMobile(
  token: string,
  assignmentId: string,
  input: { title: string; note: string; file_ids: string[] },
) {
  return apiFetch(`${MATERIALS}/${path(assignmentId)}`, { method: 'POST', body: JSON.stringify(input) }, token);
}

export function removeMaterialMobile(token: string, assignmentId: string, id: string) {
  return apiFetch(`${MATERIALS}/${path(assignmentId, id)}`, { method: 'DELETE' }, token);
}

export function listChildMaterialsMobile(token: string) {
  return apiFetch('/v1/linked-contact/materials', { method: 'GET' }, token);
}
