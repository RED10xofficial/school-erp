import type {
  CalendarEvent,
  CalendarEventKind,
  CalendarHolidayType,
} from './calendar-api';

export type CalendarView = 'month' | 'week' | 'day';

export type CalendarInstance = CalendarEvent & {
  instance_start: string;
  instance_end: string;
  instance_id: string;
};

const MAX_RECUR_YEARS = 2;
const MONTH_CELLS = 42;

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(iso: string, days: number): string {
  const dt = parseIso(iso);
  dt.setDate(dt.getDate() + days);
  return formatIso(dt);
}

function addMonths(iso: string, months: number): string {
  const dt = parseIso(iso);
  dt.setMonth(dt.getMonth() + months);
  return formatIso(dt);
}

function addYears(iso: string, years: number): string {
  const dt = parseIso(iso);
  dt.setFullYear(dt.getFullYear() + years);
  return formatIso(dt);
}

function eventDurationDays(start: string, end: string): number {
  const a = parseIso(start).getTime();
  const b = parseIso(end).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function eventColor(kind: CalendarEventKind, holidayType: CalendarHolidayType | null): string {
  if (kind === 'holiday') {
    if (holidayType === 'government') return '#b42318';
    if (holidayType === 'special') return '#2f4a6b';
    return '#b54708';
  }
  return '#0d6b5c';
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

/** Sunday-based week start (Google Calendar style). */
export function startOfWeek(date: Date): Date {
  const dt = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  dt.setDate(dt.getDate() - dt.getDay());
  return dt;
}

export function rangeForView(view: CalendarView, anchor: Date): { start: string; end: string } {
  if (view === 'month') {
    const gridStart = startOfWeek(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    const start = formatIso(gridStart);
    return { start, end: addDays(start, MONTH_CELLS - 1) };
  }
  if (view === 'week') {
    const start = formatIso(startOfWeek(anchor));
    return { start, end: addDays(start, 6) };
  }
  const iso = formatIso(anchor);
  return { start: iso, end: iso };
}

export function monthGridDays(anchor: Date): string[] {
  const { start } = rangeForView('month', anchor);
  return Array.from({ length: MONTH_CELLS }, (_, i) => addDays(start, i));
}

export function weekDays(anchor: Date): string[] {
  const start = formatIso(startOfWeek(anchor));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function isSameMonth(iso: string, anchor: Date): boolean {
  const dt = parseIso(iso);
  return dt.getFullYear() === anchor.getFullYear() && dt.getMonth() === anchor.getMonth();
}

export function isToday(iso: string): boolean {
  return iso === formatIso(new Date());
}

export function shiftAnchor(view: CalendarView, anchor: Date, delta: number): Date {
  const dt = new Date(anchor);
  if (view === 'month') dt.setMonth(dt.getMonth() + delta);
  else if (view === 'week') dt.setDate(dt.getDate() + delta * 7);
  else dt.setDate(dt.getDate() + delta);
  return dt;
}

export function periodLabel(view: CalendarView, anchor: Date, locale: string): string {
  if (view === 'day') {
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(
      anchor,
    );
  }
  if (view === 'week') {
    const days = weekDays(anchor);
    const start = parseIso(days[0]);
    const end = parseIso(days[6]);
    const fmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
    const yearFmt = new Intl.DateTimeFormat(locale, { year: 'numeric' });
    if (start.getMonth() === end.getMonth()) {
      return `${fmt.format(start)} – ${end.getDate()}, ${yearFmt.format(end)}`;
    }
    return `${fmt.format(start)} – ${fmt.format(end)}, ${yearFmt.format(end)}`;
  }
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(anchor);
}

export function weekdayLabels(locale: string): string[] {
  const sunday = new Date(2024, 0, 7);
  return Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(sunday);
    dt.setDate(dt.getDate() + i);
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(dt).toUpperCase();
  });
}

export function weekDayHeader(iso: string, locale: string): { dow: string; day: number } {
  const dt = parseIso(iso);
  return {
    dow: new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(dt).toUpperCase(),
    day: dt.getDate(),
  };
}

export function timezoneOffsetLabel(): string {
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const h = String(Math.floor(abs / 60)).padStart(2, '0');
  const m = String(abs % 60).padStart(2, '0');
  return `GMT${sign}${h}:${m}`;
}

export type AllDayBarLayout = {
  row: CalendarInstance;
  startCol: number;
  span: number;
  lane: number;
};

/** Position all-day bars across the week columns (Google Calendar style). */
export function layoutAllDayBars(instances: CalendarInstance[], days: string[]): AllDayBarLayout[] {
  const weekStart = days[0];
  const weekEnd = days[6];
  const seen = new Set<string>();
  const bars: AllDayBarLayout[] = [];

  for (const row of instances) {
    if (row.instance_end < weekStart || row.instance_start > weekEnd) continue;
    if (seen.has(row.instance_id)) continue;
    seen.add(row.instance_id);

    const clipStart = row.instance_start < weekStart ? weekStart : row.instance_start;
    const clipEnd = row.instance_end > weekEnd ? weekEnd : row.instance_end;
    const startCol = days.indexOf(clipStart);
    const endCol = days.indexOf(clipEnd);
    if (startCol < 0 || endCol < 0) continue;

    bars.push({ row, startCol, span: endCol - startCol + 1, lane: 0 });
  }

  bars.sort((a, b) => a.startCol - b.startCol || b.span - a.span);
  const laneEnds: number[] = [];

  for (const bar of bars) {
    let lane = 0;
    while (laneEnds[lane] !== undefined && laneEnds[lane] >= bar.startCol) lane += 1;
    bar.lane = lane;
    laneEnds[lane] = bar.startCol + bar.span - 1;
  }

  return bars;
}

export function dayLabel(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short' }).format(parseIso(iso));
}

export const schoolToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** The day before the event, or today when that has passed. */
export function defaultAnswerBy(startDate: string): string {
  const today = schoolToday();
  const start = Date.parse(startDate);
  const before = Number.isNaN(start) ? today : new Date(start - 86_400_000).toISOString().slice(0, 10);
  return before < today ? today : before;
}
