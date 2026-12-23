/** 1 = Monday … 7 = Sunday. */
export const isoWeekday = (date: Date) => date.getDay() || 7;

/** 1 January 2024 was a Monday. */
export function weekdayName(day: number, language: string, style: 'long' | 'short') {
  return new Date(2024, 0, day).toLocaleDateString(language, { weekday: style });
}

/** Today, or the next school day after it: on Sunday parents want Monday. */
export function firstDayToShow(days: number[], today: number): number {
  return days.find((day) => day >= today) ?? days[0] ?? today;
}
