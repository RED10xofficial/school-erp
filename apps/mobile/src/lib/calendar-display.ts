import type { CalendarEvent } from './api';
import { isoToLocalDate, localDateToIso, todayIsoLocal } from './dates';

export type MonthSection = {
  key: string;
  label: string;
  data: CalendarEvent[];
};

export type CalendarInstance = CalendarEvent & {
  instance_start: string;
  instance_end: string;
  instance_id: string;
};

const MAX_RECUR_YEARS = 2;
const MONTH_CELLS = 42;

function addDays(iso: string, days: number): string {
  const dt = isoToLocalDate(iso);
  dt.setDate(dt.getDate() + days);
  return localDateToIso(dt);
}

function addMonths(iso: string, months: number): string {
  const dt = isoToLocalDate(iso);
  dt.setMonth(dt.getMonth() + months);
  return localDateToIso(dt);
}

function addYears(iso: string, years: number): string {
  const dt = isoToLocalDate(iso);
  dt.setFullYear(dt.getFullYear() + years);
  return localDateToIso(dt);
}

function eventDurationDays(start: string, end: string): number {
  const a = isoToLocalDate(start).getTime();
  const b = isoToLocalDate(end).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

function nextOccurrenceStart(start: string, recurrence: CalendarEvent['recurrence']): string {
  if (recurrence === 'weekly') return addDays(start, 7);
  if (recurrence === 'monthly') return addMonths(start, 1);
  if (recurrence === 'yearly') return addYears(start, 1);
  return start;
}

/** Expand recurring series into instances visible in [rangeStart, rangeEnd]. */
export function expandCalendarEvents(
  events: CalendarEvent[],
  rangeStart: string,
  rangeEnd: string,
): CalendarInstance[] {
  const capEnd = addYears(rangeEnd, MAX_RECUR_YEARS);
  const out: CalendarInstance[] = [];

  for (const event of events) {
    const span = eventDurationDays(event.start_date, event.end_date);
    let cursor = event.start_date;
    let guard = 0;

    while (cursor <= rangeEnd && guard < 500) {
      guard += 1;
      const instanceEnd = addDays(cursor, span);
      if (instanceEnd >= rangeStart && cursor <= rangeEnd) {
        out.push({
          ...event,
          instance_start: cursor,
          instance_end: instanceEnd,
          instance_id: `${event.id}__${cursor}`,
        });
      }

      if (event.recurrence === 'none') break;

      const until = event.recurrence_until ?? capEnd;
      cursor = nextOccurrenceStart(cursor, event.recurrence);
      if (cursor > until) break;
    }
  }

  return out;
}

export function eventsForDate(instances: CalendarInstance[], iso: string): CalendarInstance[] {
  return instances.filter((row) => row.instance_start <= iso && iso <= row.instance_end);
}

function startOfWeek(date: Date): Date {
  const dt = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  dt.setDate(dt.getDate() - dt.getDay());
  return dt;
}

export type CalendarView = 'month' | 'week' | 'day';

export function monthGridRange(anchor: Date): { start: string; end: string } {
  const gridStart = startOfWeek(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  const start = localDateToIso(gridStart);
  return { start, end: addDays(start, MONTH_CELLS - 1) };
}

export function monthGridDays(anchor: Date): string[] {
  const { start } = monthGridRange(anchor);
  return Array.from({ length: MONTH_CELLS }, (_, i) => addDays(start, i));
}

export function isSameMonth(iso: string, anchor: Date): boolean {
  const dt = isoToLocalDate(iso);
  return dt.getFullYear() === anchor.getFullYear() && dt.getMonth() === anchor.getMonth();
}

export function isToday(iso: string): boolean {
  return iso === todayIsoLocal();
}

export function shiftMonthAnchor(anchor: Date, delta: number): Date {
  const dt = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  dt.setMonth(dt.getMonth() + delta);
  return dt;
}

export function weekDays(anchor: Date): string[] {
  const start = localDateToIso(startOfWeek(anchor));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function rangeForView(view: CalendarView, anchor: Date): { start: string; end: string } {
  if (view === 'month') return monthGridRange(anchor);
  if (view === 'week') {
    const start = localDateToIso(startOfWeek(anchor));
    return { start, end: addDays(start, 6) };
  }
  const iso = localDateToIso(anchor);
  return { start: iso, end: iso };
}

export function shiftAnchor(view: CalendarView, anchor: Date, delta: number): Date {
  const dt = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  if (view === 'month') dt.setMonth(dt.getMonth() + delta);
  else if (view === 'week') dt.setDate(dt.getDate() + delta * 7);
  else dt.setDate(dt.getDate() + delta);
  return dt;
}

export function periodLabel(view: CalendarView, anchor: Date, locale: string): string {
  if (view === 'day') {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(anchor);
  }
  if (view === 'week') {
    const days = weekDays(anchor);
    const start = isoToLocalDate(days[0]);
    const end = isoToLocalDate(days[6]);
    const fmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
    const yearFmt = new Intl.DateTimeFormat(locale, { year: 'numeric' });
    if (start.getMonth() === end.getMonth()) {
      return `${fmt.format(start)} – ${end.getDate()}, ${yearFmt.format(end)}`;
    }
    return `${fmt.format(start)} – ${fmt.format(end)}, ${yearFmt.format(end)}`;
  }
  return monthPeriodLabel(anchor, locale);
}

export function weekDayHeader(iso: string, locale: string): { dow: string; day: number } {
  const dt = isoToLocalDate(iso);
  return {
    dow: new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(dt),
    day: dt.getDate(),
  };
}

export function monthPeriodLabel(anchor: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(anchor);
}

export function weekdayLabels(locale: string): string[] {
  const sunday = new Date(2024, 0, 7);
  return Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(sunday);
    dt.setDate(dt.getDate() + i);
    return new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(dt);
  });
}

export function eventColor(
  kind: CalendarEvent['kind'],
  holidayType: CalendarEvent['holiday_type'],
): string {
  if (kind === 'holiday') {
    if (holidayType === 'government') return '#b42318';
    if (holidayType === 'special') return '#2f4a6b';
    return '#b54708';
  }
  return '#0d6b5c';
}

export function groupEventsByMonth(events: CalendarEvent[], locale: string): MonthSection[] {
  const sorted = [...events].sort(
    (a, b) => a.start_date.localeCompare(b.start_date) || a.title.localeCompare(b.title),
  );
  const sections = new Map<string, CalendarEvent[]>();

  for (const event of sorted) {
    const key = event.start_date.slice(0, 7);
    const bucket = sections.get(key);
    if (bucket) bucket.push(event);
    else sections.set(key, [event]);
  }

  return Array.from(sections.entries()).map(([key, data]) => {
    const [y, m] = key.split('-').map(Number);
    return {
      key,
      label: new Date(y, m - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
      data,
    };
  });
}

export function formatEventDateRange(
  start: string,
  end: string,
  locale: string,
  formatDateLabel: (iso: string, locale?: string) => string,
): string {
  if (end === start) return formatDateLabel(start, locale);
  return `${formatDateLabel(start, locale)} – ${formatDateLabel(end, locale)}`;
}
