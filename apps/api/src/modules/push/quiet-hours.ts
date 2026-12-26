/**
 * F45 — when ordinary alerts wait: at night, and on Sundays and school holidays. Teachers can add
 * their own hours for chat. All times are in India, written like `2026-12-28T06:00`.
 */
import { addDays } from '../../lib/dated-keys';
import { schoolHolidays } from '../calendar/calendar-store';
import { nowIst } from '../fees/fees-store';
import { getPushUser, type Hours } from './device-store';

/** Quiet from the evening `from` until the morning `to`. */
export type QuietHours = { enabled: boolean; from: string; to: string; rest_days: boolean };

const KEY = 'push:quiet-hours';
const DEFAULT: QuietHours = { enabled: true, from: '21:00', to: '06:00', rest_days: true };

export async function getQuietHours(kv: KVNamespace): Promise<QuietHours> {
  const raw = await kv.get(KEY);
  return raw ? (JSON.parse(raw) as QuietHours) : DEFAULT;
}

export const saveQuietHours = (kv: KVNamespace, hours: QuietHours) => kv.put(KEY, JSON.stringify(hours));

type Rules = { quiet: Hours | null; office: Hours | null; isRestDay: (date: string) => boolean };

/** The first moment from `now` on at which an ordinary alert may be sent. */
export function nextAllowed(now: string, { quiet, office, isRestDay }: Rules): string {
  let at = now;
  // Each round moves forward, at most through a long holiday.
  for (let round = 0; round < 200; round += 1) {
    const [date, time] = at.split('T') as [string, string];
    if (isRestDay(date)) at = `${addDays(date, 1)}T00:00`;
    else if (quiet && time >= quiet.from) at = `${addDays(date, 1)}T${quiet.to}`;
    else if (quiet && time < quiet.to) at = `${date}T${quiet.to}`;
    else if (office && time >= office.to) at = `${addDays(date, 1)}T${office.from}`;
    else if (office && time < office.from) at = `${date}T${office.from}`;
    else return at;
  }
  return at;
}

/** Tells for any day whether ordinary alerts wait because it is a Sunday or a school holiday. */
export async function restDays(kv: KVNamespace): Promise<(date: string) => boolean> {
  const settings = await getQuietHours(kv);
  if (!settings.enabled || !settings.rest_days) return () => false;
  const isHoliday = await schoolHolidays(kv);
  return (date) => new Date(date).getUTCDay() === 0 || isHoliday(date);
}

/** Until when an alert has to wait, or null when it may go now. */
export async function waitsUntil(kv: KVNamespace, office: Hours | null = null): Promise<string | null> {
  const settings = await getQuietHours(kv);
  if (!settings.enabled && !office) return null;
  const now = nowIst();
  const at = nextAllowed(now, {
    quiet: settings.enabled ? settings : null,
    office,
    isRestDay: await restDays(kv),
  });
  return at === now ? null : at;
}

/** Until when a teacher is not told about a new chat message. */
export const teacherWaitsUntil = async (kv: KVNamespace, userId: string) =>
  waitsUntil(kv, (await getPushUser(kv, userId)).office_hours);
