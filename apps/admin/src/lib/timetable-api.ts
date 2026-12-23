import type { ApiError } from './auth-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      credentials: 'include',
      ...(body === undefined
        ? {}
        : { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const parsed = (await res.json().catch(() => ({}))) as T & ApiError;
    return res.ok ? { ok: true, body: parsed } : { ok: false, status: res.status, body: parsed };
  } catch {
    return { ok: false, status: 0, body: { error: { code: 'NETWORK', message: '' } } };
  }
}

export type Period = { id: string; start: string; end: string };
export type TimetableSettings = { days: number[]; periods: Period[] };
export type SettingsInput = { days: number[]; periods: { id?: string; start: string; end: string }[] };
export type Slot = { day: number; period_id: string; subject_id: string };

export type DivisionTimetable = TimetableSettings & {
  subjects: { id: string; name: string; teachers: string[] }[];
  slots: Slot[];
  /** When this class's teachers are teaching another class. */
  busy: { day: number; period_id: string; subject_id: string; teacher_name: string; class_label: string }[];
};

const BASE = '/v1/admin/timetable';
const divisionPath = (divisionId: string) => `${BASE}/${encodeURIComponent(divisionId)}`;

export const timetableApi = {
  settings: () => request<TimetableSettings>(BASE),
  saveSettings: (input: SettingsInput) => request<TimetableSettings>(BASE, input),
  division: (divisionId: string) => request<DivisionTimetable>(divisionPath(divisionId)),
  saveDivision: (divisionId: string, slots: Slot[]) =>
    request<DivisionTimetable>(divisionPath(divisionId), { slots }),
};

/** 1 = Monday … 7 = Sunday; 1 January 2024 was a Monday. */
export function weekdayName(day: number, language: string, style: 'long' | 'short' = 'long') {
  return new Date(2024, 0, day).toLocaleDateString(language, { weekday: style });
}
