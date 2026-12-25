/** Local calendar date ↔ ISO `YYYY-MM-DD` (no UTC drift). */
export function isoToLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function localDateToIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayIsoLocal(): string {
  return localDateToIso(new Date());
}

export function formatDateLabel(iso: string, locale?: string): string {
  return isoToLocalDate(iso).toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** The day in India of a moment, whatever this phone is set to. */
export function schoolDay(iso: string): string {
  return new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
}

/** Time of day as `HH:MM` on this phone. */
export function toTime(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function timeToLocalDate(time: string): Date {
  const [h, m] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date;
}

/** HH:MM in India, where the school is. */
export const schoolTime = (iso: string): string =>
  new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(11, 16);
