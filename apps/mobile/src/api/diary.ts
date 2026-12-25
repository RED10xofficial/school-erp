import { apiFetch } from './http';

export type DiaryKind = 'taught' | 'bring';

/** A class and subject of the teacher, or the whole class of a class teacher (no subject). */
export type DiaryPlace = {
  id: string;
  class_name: string;
  division_name: string;
  subject_name: string | null;
  written_today: boolean;
};

export type DiaryEntry = { date: string; text: string };
export type TeacherDiary = {
  /** The day in India. */
  today: string;
  tomorrow: string;
  first_day: string;
  last_day: string;
  next_school_day: string;
  taught: DiaryEntry[];
  bring: DiaryEntry[];
};

export type DiaryLine = { subject_name: string | null; text: string };
export type ChildDiary = {
  today: string;
  bring: (DiaryLine & { date: string })[];
  days: {
    date: string;
    away: boolean;
    taught: DiaryLine[];
    homework: { id: string; title: string; subject_name: string; due_on: string }[];
  }[];
};

const TEACHER = '/v1/teacher/diary';

export function listDiaryPlacesMobile(token: string) {
  return apiFetch(TEACHER, { method: 'GET' }, token);
}

export function getTeacherDiaryMobile(token: string, placeId: string) {
  return apiFetch(`${TEACHER}/${encodeURIComponent(placeId)}`, { method: 'GET' }, token);
}

/** Empty text removes the entry. */
export function saveDiaryMobile(token: string, placeId: string, input: DiaryEntry & { kind: DiaryKind }) {
  return apiFetch(`${TEACHER}/${encodeURIComponent(placeId)}`, { method: 'PUT', body: JSON.stringify(input) }, token);
}

export function getChildDiaryMobile(token: string) {
  return apiFetch('/v1/linked-contact/diary', { method: 'GET' }, token);
}
