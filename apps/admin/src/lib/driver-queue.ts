/**
 * F60 — what the driver taps without internet. It is kept on the phone, shown at once as if it had
 * arrived, and sent in order with its age when the internet is back. Positions are not kept: only
 * where the bus is now matters.
 */
import { SCHOOL, type DriverBus, type DriverChild, type DriverReport, type DriverStop } from './bus-trip-api';

type Action =
  | { path: 'reached'; body: { stop_id: string } }
  | { path: 'list'; body: { place: string; ticked: string[] } }
  | { path: 'report'; body: DriverReport }
  | { path: 'end'; body: { all_off: boolean } };
export type Tap = Action & { at: number; trip: string };
export type DriverAction = Action;

type Trip = NonNullable<DriverBus['trip']>;

function withStates(
  stops: DriverStop[],
  isReached: (stop: DriverStop) => boolean,
  skipped: (stop: DriverStop) => boolean
) {
  let next = true;
  return stops.map((stop): DriverStop => {
    if (skipped(stop)) return { ...stop, state: 'skipped' };
    if (isReached(stop)) return { ...stop, state: 'reached' };
    const state = next ? 'next' : 'ahead';
    next = false;
    return { ...stop, state };
  });
}

function reached(trip: Trip, stopId: string): Trip {
  const index = trip.stops.findIndex((s) => s.id === stopId);
  const passed = new Set(trip.stops.slice(0, index + 1).map((s) => s.id));
  return {
    ...trip,
    stops: withStates(
      trip.stops,
      (s) => s.state === 'reached' || passed.has(s.id),
      (s) => s.state === 'skipped' && s.id !== stopId
    ),
  };
}

function marked(trip: Trip, place: string, ticked: string[]): Trip {
  const drop = trip.direction === 'afternoon' && place !== SCHOOL;
  const mark = (child: DriverChild, been: boolean): DriverChild => {
    const { state } = child;
    if (ticked.includes(child.id)) return { ...child, state: drop || state === 'off' ? 'off' : 'on' };
    if (drop) return { ...child, state: state === 'off' ? 'on' : state };
    return { ...child, state: state === 'on' || (!state && been && child.expected) ? 'missed' : state };
  };
  const stops = trip.stops.map((stop) => {
    const here = place === SCHOOL || stop.id === place;
    const been = place === SCHOOL || stop.state === 'reached';
    if (!here) return stop;
    return {
      ...stop,
      listed: stop.listed || (place !== SCHOOL && been),
      children: stop.children.map((c) => mark(c, been)),
    };
  });
  return {
    ...trip,
    stops,
    school_listed: trip.school_listed || place === SCHOOL,
    on_bus: stops.flatMap((s) => s.children).filter((c) => c.state === 'on').length,
  };
}

/** The bus as it will be once the tap has arrived. */
export function applyTap(bus: DriverBus, tap: DriverAction): DriverBus {
  const trip = bus.trip;
  if (!trip) return bus;
  if (tap.path === 'end') return { ...bus, trip: null };
  if (tap.path === 'reached') return { ...bus, trip: reached(trip, tap.body.stop_id) };
  if (tap.path === 'list') return { ...bus, trip: marked(trip, tap.body.place, tap.body.ticked) };
  const report = tap.body;
  const left = report.kind === 'route_changed' ? report.skipped : report.kind === 'normal' ? [] : null;
  return {
    ...bus,
    route: {
      ...bus.route,
      service_status: report.kind === 'late' ? 'delayed' : report.kind,
      status_minutes: report.kind === 'late' ? report.minutes : null,
      status_note: null,
    },
    trip: left
      ? {
          ...trip,
          stops: withStates(
            trip.stops,
            (s) => s.state === 'reached',
            (s) => s.state !== 'reached' && left.includes(s.id)
          ),
        }
      : trip,
  };
}

// --- On the phone ---

export type Saved = { bus: DriverBus | null; queue: Tap[] };
const PREFIX = 'classsync.driver.';
/** After this the server no longer has the trip either. */
const KEEP_MS = 12 * 60 * 60_000;
/** Each link has its own place: a relief driver may have two. Enough to tell them apart, too little to use one. */
const placeOf = (key: string) => PREFIX + key.slice(0, 8);

/** Names of children stay on the phone only while a trip runs or something waits to be sent. */
export function saveDriver(key: string, { bus, queue }: Saved): void {
  try {
    if (!bus?.trip && queue.length === 0) localStorage.removeItem(placeOf(key));
    else localStorage.setItem(placeOf(key), JSON.stringify({ at: Date.now(), bus, queue }));
  } catch {
    // A phone without room: everything still works while the page stays open.
  }
}

export function savedDriver(key: string): Saved {
  try {
    for (const place of Object.keys(localStorage).filter((name) => name.startsWith(PREFIX))) {
      const { at } = JSON.parse(localStorage.getItem(place) ?? '{}') as { at?: number };
      if (!at || Date.now() - at > KEEP_MS) localStorage.removeItem(place);
    }
    const saved = JSON.parse(localStorage.getItem(placeOf(key)) ?? 'null') as Saved | null;
    if (saved) return { bus: saved.bus, queue: saved.queue };
  } catch {
    // Not readable: the same as nothing saved.
  }
  return { bus: null, queue: [] };
}
