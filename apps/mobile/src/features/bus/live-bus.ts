import type { LiveTrip } from '../../api/bus';

export const minutesSince = (iso: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));

/** What matters most to this family about a bus on the road. */
export function busHeadline(trip: LiveTrip): { key: string; count: number } {
  const away = trip.child.stops_away;
  const line = (name: string, count = 0) => ({ key: `parent.bus.live.${name}`, count });
  if (away === 1) return line('yourNext');
  if (away) return line('away', away);
  const state = trip.stops.find((s) => s.id === trip.child.stop_id)?.state;
  if (state === 'skipped') return line('skipped');
  return line(state === 'reached' ? 'passed' : 'onRoad');
}
