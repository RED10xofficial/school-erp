/** F58 — what the phone's own calendar gets. Never the child's name: calendars are often shared. */
type Days = { title: string; notes: string; from: string; to: string };
export type PhoneCalendarEntry = { title: string; notes: string; startDate: Date; endDate: Date; allDay: boolean };

const DAY_MS = 86_400_000;

/**
 * Whole days. iOS takes the last day itself, in the phone's time; Android takes UTC and the
 * midnight after the last day.
 */
export function daysEntry({ title, notes, from, to }: Days, os: string): PhoneCalendarEntry {
  const android = os === 'android';
  const at = (date: string) => new Date(android ? `${date}T00:00:00Z` : `${date}T00:00:00`);
  const end = at(to);
  return { title, notes, startDate: at(from), endDate: android ? new Date(end.getTime() + DAY_MS) : end, allDay: true };
}

/** A booked time, which is always in Indian time. */
export function timeEntry(
  { title, notes, date, time, minutes }: { title: string; notes: string; date: string; time: string; minutes: number },
): PhoneCalendarEntry {
  const startDate = new Date(`${date}T${time}:00+05:30`);
  return { title, notes, startDate, endDate: new Date(startDate.getTime() + minutes * 60_000), allDay: false };
}
