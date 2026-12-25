import type { BusRide, LiveTrip } from '../../api/bus';
import { schoolTime } from '../../lib/dates';

export const minutesSince = (iso: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));

export const isOffBus = (ride: BusRide | null) => ride?.state === 'missed' || ride?.state === 'off';

/** What matters most to this family about a bus on the road. */
export function busHeadline(trip: LiveTrip, ride: BusRide | null = null): { key: string; count: number } {
  const away = trip.child.stops_away;
  const line = (name: string, count = 0) => ({ key: `parent.bus.live.${name}`, count });
  // F51 — a child who is not on the bus does not wait for a stop.
  if (isOffBus(ride)) return line('onRoad');
  if (away === 1) return line('yourNext');
  if (away) return line('away', away);
  const state = trip.stops.find((s) => s.id === trip.child.stop_id)?.state;
  if (state === 'skipped') return line('skipped');
  return line(state === 'reached' ? 'passed' : 'onRoad');
}

/** F51 — "On the bus since 07:31". Times are those of the school, also for a parent abroad. */
export function rideLine(direction: 'morning' | 'afternoon', ride: BusRide): { key: string; time: string } {
  const at = { on: ride.on_at, off: ride.off_at, missed: ride.missed_at }[ride.state];
  return { key: `parent.bus.ride.${direction}.${ride.state}`, time: at ? schoolTime(at) : '' };
}
