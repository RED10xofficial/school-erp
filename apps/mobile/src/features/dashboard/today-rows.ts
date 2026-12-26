import type { ChildToday } from '../../api/inbox';
import { isoToLocalDate, localDateToIso } from '../../lib/dates';
import { formatInr } from '../../lib/money';
import { rideLine } from '../bus/live-bus';

export type TodayTarget = 'Inbox' | 'Diary' | 'Homework' | 'Bus' | 'Calendar' | 'Meetings' | 'Documents' | 'Fees';
export type TodayRow = { target: TodayTarget; title: string; lines: string[]; urgent?: boolean };
type Translate = (key: string, values?: Record<string, unknown>) => string;

/** "Fri, 3 Jul" */
export const shortDay = (iso: string, locale: string) =>
  isoToLocalDate(iso).toLocaleDateString(locale === 'ml' ? 'ml-IN' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

function nextDay(iso: string): string {
  const date = isoToLocalDate(iso);
  date.setDate(date.getDate() + 1);
  return localDateToIso(date);
}

function busRow(bus: NonNullable<ChildToday['bus']>, t: Translate): TodayRow {
  const { trip, ride, service_status, pickup_time, drop_time, stop_name } = bus;
  const problem = service_status !== 'normal';
  const lines: string[] = [];
  let title = t('parent.today.bus');
  // F51 — what happened to the child matters more than where the bus is.
  const line = ride && rideLine(ride.direction, ride);
  if (line) lines.push(t(line.key, { time: line.time }));
  const settled =
    ride && (ride.state !== 'on' || ride.direction === 'morning') && (!trip || trip.direction === ride.direction);
  if (settled) {
    if (trip) title = t('parent.bus.live.onRoad');
    if (ride.direction === 'morning' && drop_time) {
      lines.push(t('parent.today.busAfternoon', { time: drop_time, stop: stop_name }));
    }
  } else if (trip) {
    title = t('parent.bus.live.onRoad');
    if (trip.skipped) lines.push(t('parent.bus.live.skipped'));
    else if (trip.stops_away === null) lines.push(t('parent.bus.live.passed'));
    else {
      lines.push(
        trip.stops_away === 1
          ? t('parent.bus.live.yourNext')
          : t('parent.bus.live.away', { count: trip.stops_away }),
      );
      if (trip.expected) lines.push(t('parent.bus.live.expected', { time: trip.expected }));
    }
  } else {
    if (pickup_time) lines.push(t('parent.today.busMorning', { time: pickup_time, stop: stop_name }));
    if (drop_time) lines.push(t('parent.today.busAfternoon', { time: drop_time, stop: stop_name }));
  }
  if (problem) title = t('parent.today.busProblem', { status: t(`parent.bus.service.${service_status}`) });
  return { target: 'Bus', title, lines, urgent: problem || !!trip?.skipped || ride?.state === 'missed' };
}

/** Only the parts with something to say, with what needs the family first. */
export function todayRows(data: ChildToday, t: Translate, locale: string): TodayRow[] {
  const { today, bring = [], homework, bus, events, meetings, fees } = data;
  const day = (iso: string) => {
    if (iso === today) return t('parent.today.today');
    if (iso === nextDay(today)) return t('parent.today.tomorrow');
    return shortDay(iso, locale);
  };
  const rows: TodayRow[] = [];
  if (data.new_count > 0) {
    rows.push({ target: 'Inbox', title: t('parent.today.inbox', { count: data.new_count }), lines: [] });
  }
  if (bus) rows.push(busRow(bus, t));
  if (bring.length > 0) {
    rows.push({
      target: 'Diary',
      title: t('parent.today.bring'),
      lines: bring.map((b) =>
        t('parent.today.line', { text: b.subject_name ? `${b.subject_name}: ${b.text}` : b.text, date: day(b.date) }),
      ),
    });
  }
  if (homework.count > 0) {
    const lines = homework.items.map((h) =>
      t('parent.today.line', { text: h.subject_name ? `${h.subject_name}: ${h.title}` : h.title, date: day(h.due_on) }),
    );
    const more = homework.count - homework.items.length;
    if (more > 0) lines.push(t('parent.today.more', { count: more }));
    rows.push({ target: 'Homework', title: t('parent.today.homework', { count: homework.count }), lines });
  }
  if (meetings.length > 0) {
    rows.push({
      target: 'Meetings',
      title: t('parent.today.meetings'),
      lines: meetings.map((m) => t('parent.today.meetingLine', { teacher: m.teacher_name, date: day(m.date), time: m.time })),
    });
  }
  if (events.length > 0) {
    rows.push({
      target: 'Calendar',
      title: t('parent.today.events'),
      lines: events.map((e) => t('parent.today.line', { text: e.title, date: day(e.date) })),
    });
  }
  if (data.documents) {
    const { count, due_on } = data.documents;
    const late = due_on !== null && due_on < today;
    const lines = !due_on ? [] : [late ? t('parent.today.documentsLate') : t('parent.today.feesBy', { date: day(due_on) })];
    rows.push({ target: 'Documents', title: t('parent.today.documents', { total: count }), lines, urgent: late });
  }
  if (fees) {
    const overdue = fees.overdue_paise > 0;
    const lines = overdue
      ? [t('parent.today.feesLate', { amount: formatInr(fees.overdue_paise) })]
      : fees.due_on
        ? [t('parent.today.feesBy', { date: day(fees.due_on) })]
        : [];
    const title = t('parent.today.fees', { amount: formatInr(fees.amount_paise) });
    rows.push({ target: 'Fees', title, lines, urgent: overdue });
  }
  return rows;
}
