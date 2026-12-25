import type { Cover } from '../../api/staff-leave';
import type { LessonChange } from '../../api/timetable';

/** One group per day, in the order of the server. */
export function byDate<T extends { date: string }>(rows: T[]): { date: string; rows: T[] }[] {
  const days: { date: string; rows: T[] }[] = [];
  for (const row of rows) {
    const day = days.find((d) => d.date === row.date);
    if (day) day.rows.push(row);
    else days.push({ date: row.date, rows: [row] });
  }
  return days;
}

/** Classes covered on one day, each once: a class is opened, not a lesson. */
export function classesOf(rows: Cover[]): { division_id: string; class_label: string }[] {
  return rows
    .filter((row, i) => rows.findIndex((r) => r.division_id === row.division_id) === i)
    .map(({ division_id, class_label }) => ({ division_id, class_label }));
}

export const changesOn = (changes: LessonChange[] | undefined, date: string) =>
  (changes ?? []).filter((c) => c.date === date);
