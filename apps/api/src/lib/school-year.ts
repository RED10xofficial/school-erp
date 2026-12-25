import { todayIst } from '../modules/fees/fees-store';

/** 1 June, when the school year starts in Kerala. */
export function schoolYearStart(today = todayIst()): string {
  const year = Number(today.slice(0, 4));
  return `${today.slice(5, 7) >= '06' ? year : year - 1}-06-01`;
}

/** `2026-27` for the year that starts in June 2026. */
export const schoolYearName = (startYear: number) => `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;

export const nextSchoolYear = (year: string) => schoolYearName(Number(year.slice(0, 4)) + 1);
export const previousSchoolYear = (year: string) => schoolYearName(Number(year.slice(0, 4)) - 1);

/** The school year by the calendar. */
export const calendarSchoolYear = (today = todayIst()) => schoolYearName(Number(schoolYearStart(today).slice(0, 4)));

const MOVED_KEY = 'school-year:current';

/** The year the office last moved the children to (F41); null before the first move. */
export const movedSchoolYear = (kv: KVNamespace) => kv.get(MOVED_KEY);

export async function setMovedSchoolYear(kv: KVNamespace, year: string | null): Promise<void> {
  if (year === null) await kv.delete(MOVED_KEY);
  else await kv.put(MOVED_KEY, year);
}

/** The year the school works in: the children may move before 1 June. */
export async function activeSchoolYear(kv: KVNamespace): Promise<string> {
  const [moved, calendar] = [await movedSchoolYear(kv), calendarSchoolYear()];
  return moved && moved > calendar ? moved : calendar;
}
