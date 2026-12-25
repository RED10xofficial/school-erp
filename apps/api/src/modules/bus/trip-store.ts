/**
 * F44 — a bus on the road (KV). The driver's phone sends where the bus is; everything else (next
 * stop, stops away, lateness, who to alert) follows from that and the route's stops.
 *
 * Only the latest position is kept, and it goes when the trip ends: no history of where a driver was.
 *
 * ponytail: one record per route under an in-isolate lock. The driver's phone is its only frequent
 * writer. KV can serve a copy up to a minute old elsewhere, so a parent may see the bus late;
 * a Durable Object per route is the step up when that matters.
 */
import type { Env } from '../../env';
import { getTodayStatusForStudent } from '../attendance/attendance-store';
import { todayIst } from '../fees/fees-store';
import { collectedToday } from '../pickup/pickup-store';
import { getStudent, linkedContactStudentView } from '../roster/roster-store';
import { getPushUser } from '../push/device-store';
import {
  getOfficePhone,
  getRide,
  getSos,
  openBusAlerts,
  ridesOfDay,
  ridesToday,
  saveRide,
  type Ride,
  type TripDirection,
} from './boarding-store';
import {
  activeEnrolment,
  getRoute,
  listActiveEnrolments,
  listRoutes,
  saveRoute,
  studentLabel,
  withStudentLock,
  type BusRoute,
  type StopLocation,
} from './bus-store';

type TripStop = { id: string; name: string; time: string | null; location: StopLocation | null };

/** F51 — what the driver needs to know the child by. Emptied when the trip ends. */
type Rider = {
  name: string;
  class_label: string;
  stop_id: string;
  /** False on leave, absent, or already collected. The driver is not told which. */
  expected: boolean;
};

export type BusTrip = {
  route_id: string;
  direction: TripDirection;
  started_at: string;
  ended_at: string | null;
  stops: TripStop[];
  /** Index of the first stop the bus has not reached yet. */
  next: number;
  /** Stops the bus leaves out today. */
  skipped: string[];
  position: (StopLocation & { at: string }) | null;
  /** Minutes behind the timetable; 0 when on time or unknown. */
  delay_minutes: number;
  /** Who is expected on the bus today, by stop. Emptied when the trip ends. */
  riders: Record<string, string[]>;
  /** F51 — everyone with a place on this bus. */
  children: Record<string, Rider>;
  rides: Record<string, Ride>;
  /** Stops, or `school`, whose list the driver has sent. */
  listed: string[];
  /** "The bus is near" alerts already sent, by stop: 3 and/or 2 stops ahead. */
  near_sent: Record<string, number[]>;
  late_sent: boolean;
};

/** A family is told when the bus is this many stops ahead; the parent chooses which. */
export const NEAR_CHOICES = [3, 2] as const;
export type NearChoice = (typeof NEAR_CHOICES)[number];

type RideAlert = 'bus_on' | 'bus_off' | 'bus_at_school' | 'bus_not_boarded';

export type TripAlert =
  | { alert: 'near'; students: string[]; away: number; choice: NearChoice }
  | {
      alert: RideAlert | 'bus_delayed' | 'bus_breakdown' | 'bus_route_changed' | 'bus_normal' | 'bus_stop_skipped' | 'bus_stop_back';
      students: string[];
    };

export type DriverReport =
  | { kind: 'late'; minutes: number }
  | { kind: 'breakdown' }
  | { kind: 'route_changed'; skipped: string[] }
  | { kind: 'normal' };

/** A forgotten trip counts as over after this. */
const MAX_TRIP_MS = 4 * 60 * 60_000;
const TRIP_TTL_S = 60 * 60 * 12;
const AT_STOP_M = 150;
/** A phone that is less sure than this cannot tell which stop it is at. */
const MAX_ACCURACY_M = 200;
/** The bus may miss reporting at a stop or two, but a stop far ahead is only a road passed twice. */
const LOOK_AHEAD = 3;
const LATE_MIN = 10;
/** More than this is a trip outside its timetable, not a late bus. */
const MAX_DELAY_MIN = 180;

const tripKey = (routeId: string) => `bus:trip:${routeId}`;
const driverKey = (hash: string) => `bus:driver-link:${hash}`;

const EMPTY_LISTS: Pick<BusTrip, 'children' | 'rides' | 'listed'> = { children: {}, rides: {}, listed: [] };

async function readTrip(kv: KVNamespace, routeId: string): Promise<BusTrip | null> {
  const raw = await kv.get(tripKey(routeId), { type: 'text' });
  // A trip that started before F51 has no list of children.
  return raw ? { ...EMPTY_LISTS, ...(JSON.parse(raw) as Omit<BusTrip, 'children' | 'rides' | 'listed'>) } : null;
}

const writeTrip = (kv: KVNamespace, trip: BusTrip) =>
  kv.put(tripKey(trip.route_id), JSON.stringify(trip), { expirationTtl: TRIP_TTL_S });

const isRunning = (trip: BusTrip | null, now = Date.now()): trip is BusTrip =>
  trip != null && !trip.ended_at && now - Date.parse(trip.started_at) < MAX_TRIP_MS;

const lockTrip = <T>(routeId: string, fn: () => Promise<T>) => withStudentLock(`trip:${routeId}`, fn);

// --- The driver's link ---

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A new link for a route. The old one stops working; the key itself is not kept. */
export async function createDriverLink(kv: KVNamespace, routeId: string): Promise<string | null> {
  const route = await getRoute(kv, routeId);
  if (!route) return null;
  const key = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const hash = await sha256(key);
  await kv.put(driverKey(hash), routeId);
  if (route.driver_link) await kv.delete(driverKey(route.driver_link.hash));
  await saveRoute(kv, { ...route, driver_link: { hash, created_at: new Date().toISOString() } });
  return key;
}

export async function removeDriverLink(kv: KVNamespace, routeId: string): Promise<boolean> {
  const route = await getRoute(kv, routeId);
  if (!route) return false;
  if (route.driver_link) await kv.delete(driverKey(route.driver_link.hash));
  await saveRoute(kv, { ...route, driver_link: null });
  return true;
}

/** The route a driver's key opens. The route has the last word, so a replaced link is dead at once. */
export async function routeForDriver(kv: KVNamespace, key: string | undefined): Promise<BusRoute | null> {
  if (!key || !/^[0-9a-f]{48}$/.test(key)) return null;
  const hash = await sha256(key);
  const routeId = await kv.get(driverKey(hash));
  const route = routeId ? await getRoute(kv, routeId) : null;
  return route?.active && route.driver_link?.hash === hash ? route : null;
}

// --- What follows from the position ---

function metres(a: StopLocation, b: StopLocation): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

/** Minutes since midnight in India. */
const istMinutes = (now: number) => Math.floor((now + 330 * 60_000) / 60_000) % 1440;
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

function behind(time: string | null, now: number): number {
  const late = time ? istMinutes(now) - toMinutes(time) : 0;
  return late > 0 && late <= MAX_DELAY_MIN ? late : 0;
}

/** Stops still to come, in order, without the ones left out today. */
const ahead = (trip: BusTrip) => trip.stops.slice(trip.next).filter((s) => !trip.skipped.includes(s.id));

/** Not those who did not get on, or have got off. */
const ridersOf = (trip: BusTrip, stops: { id: string }[]) =>
  stops
    .flatMap((s) => trip.riders[s.id] ?? [])
    .filter((id) => !trip.rides[id] || trip.rides[id].state === 'on');

const aboard = (trip: BusTrip) => Object.keys(trip.rides).filter((id) => trip.rides[id]!.state === 'on');

/** In the afternoon the children who got off no longer need to know. In the morning all are on the bus or waiting. */
const concerned = (trip: BusTrip) =>
  trip.direction === 'morning'
    ? ridersOf(trip, trip.stops)
    : [...new Set([...ridersOf(trip, trip.stops.slice(trip.next)), ...aboard(trip)])];

function nearAlerts(trip: BusTrip): TripAlert[] {
  const alerts: TripAlert[] = [];
  ahead(trip)
    .slice(0, NEAR_CHOICES[0])
    .forEach((stop, i) => {
      const students = ridersOf(trip, [stop]);
      for (const choice of NEAR_CHOICES) {
        const sent = trip.near_sent[stop.id] ?? [];
        if (i + 1 > choice || sent.includes(choice)) continue;
        trip.near_sent[stop.id] = [...sent, choice];
        if (students.length > 0) alerts.push({ alert: 'near', students, away: i + 1, choice });
      }
    });
  return alerts;
}

function reach(trip: BusTrip, index: number, now: number) {
  trip.delay_minutes = behind(trip.stops[index]!.time, now);
  trip.next = index + 1;
}

/** Not when the driver or office already said something about the bus: that is the better word. */
function lateAlert(trip: BusTrip, route: BusRoute): TripAlert[] {
  if (trip.late_sent || trip.delay_minutes < LATE_MIN || route.service_status !== 'normal') return [];
  trip.late_sent = true;
  return [{ alert: 'bus_delayed', students: ridersOf(trip, ahead(trip)) }];
}

function move(trip: BusTrip, position: StopLocation & { accuracy: number | null }, now: number) {
  trip.position = { lat: position.lat, lng: position.lng, at: new Date(now).toISOString() };
  if ((position.accuracy ?? 0) <= MAX_ACCURACY_M) {
    const here = ahead(trip)
      .slice(0, LOOK_AHEAD)
      .find((s) => s.location && metres(s.location, position) <= AT_STOP_M);
    if (here) reach(trip, trip.stops.indexOf(here), now);
  }
  // A bus that should already have been at its next stop is late before it gets there.
  trip.delay_minutes = Math.max(trip.delay_minutes, behind(ahead(trip)[0]?.time ?? null, now));
}

// --- What the driver does ---

type Changed = { trip: BusTrip; alerts: TripAlert[] };
type NoTrip = { error: 'NO_TRIP' | 'NOT_FOUND' | 'NO_STOPS' | 'CHILDREN_ON_BUS' };

/** Drop order: by time when every stop has one, else the morning order backwards. */
function tripStops(route: BusRoute, direction: TripDirection): TripStop[] {
  const stops = route.stops.map((s) => ({
    id: s.id,
    name: s.name,
    time: direction === 'morning' ? s.pickup_time : s.drop_time,
    location: s.location ?? null,
  }));
  if (direction === 'morning') return stops;
  return stops.every((s) => s.time) ? stops.sort((a, b) => a.time!.localeCompare(b.time!)) : stops.reverse();
}

/** What a driver said on an earlier trip is over; what the office set stays until the office changes it. */
async function clearDriverStatus(kv: KVNamespace, route: BusRoute, keepBreakdown: boolean): Promise<BusRoute> {
  if (route.status_by !== 'driver' || (keepBreakdown && route.service_status === 'breakdown')) return route;
  return setStatus(kv, route, 'normal', null);
}

async function setStatus(
  kv: KVNamespace,
  route: BusRoute,
  status: BusRoute['service_status'],
  minutes: number | null,
): Promise<BusRoute> {
  const next: BusRoute = {
    ...route,
    service_status: status,
    status_note: null,
    status_minutes: minutes,
    status_by: status === 'normal' ? null : 'driver',
    status_updated_at: new Date().toISOString(),
  };
  await saveRoute(kv, next);
  return next;
}

/** F51 — the day of the trip in India. */
const dayOf = (iso: string | number) => new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);

const rideRef = (trip: BusTrip, student_id: string) => ({
  date: dayOf(trip.started_at),
  route_id: trip.route_id,
  direction: trip.direction,
  student_id,
});

/** F51 — not on approved leave, marked absent, or (going home) already collected by a guardian. */
async function isExpected(kv: KVNamespace, studentId: string, direction: TripDirection, collected: Set<string>) {
  const student = await getStudent(kv, studentId);
  if (!student || collected.has(studentId)) return false;
  const day = await getTodayStatusForStudent(kv, student, todayIst());
  return day.status !== 'leave' && day.status !== 'absent' && day.half_leave !== direction;
}

const gone = async (kv: KVNamespace, direction: TripDirection) =>
  direction === 'afternoon' ? collectedToday(kv) : new Set<string>();

/** F51 — everyone with a place on the bus, and what was marked if this trip was already started today. */
async function loadChildren(kv: KVNamespace, trip: BusTrip): Promise<void> {
  const places = (await listActiveEnrolments(kv)).filter((e) => e.route_id === trip.route_id);
  const collected = await gone(kv, trip.direction);
  const found = await Promise.all(
    places.map(async ({ student_id, stop_id }) => {
      const [label, expected, ride] = await Promise.all([
        studentLabel(kv, student_id),
        isExpected(kv, student_id, trip.direction, collected),
        getRide(kv, rideRef(trip, student_id)),
      ]);
      const rider: Rider = {
        name: label.name,
        class_label: [label.class_name, label.division_name].filter(Boolean).join(' '),
        stop_id,
        expected,
      };
      return { student_id, rider, ride };
    }),
  );
  for (const { student_id, rider, ride } of found) {
    trip.children[student_id] = rider;
    if (rider.expected) (trip.riders[rider.stop_id] ??= []).push(student_id);
    if (!ride) continue;
    trip.rides[student_id] = ride;
    const list = trip.direction === 'morning' || ride.state === 'off' ? rider.stop_id : SCHOOL;
    trip.listed = [...new Set([...trip.listed, list, ...(trip.direction === 'afternoon' ? [SCHOOL] : [])])];
  }
}

/** Starting twice (a reloaded page) carries on with the trip that is running. */
export function startTrip(kv: KVNamespace, routeId: string, direction: TripDirection): Promise<Changed | NoTrip> {
  return lockTrip(routeId, async () => {
    const running = await readTrip(kv, routeId);
    if (isRunning(running)) return { trip: running, alerts: [] };
    const route = await getRoute(kv, routeId);
    if (!route) return { error: 'NOT_FOUND' as const };
    if (route.stops.length === 0) return { error: 'NO_STOPS' as const };
    await clearDriverStatus(kv, route, false);
    const trip: BusTrip = {
      route_id: routeId,
      direction,
      started_at: new Date().toISOString(),
      ended_at: null,
      stops: tripStops(route, direction),
      next: 0,
      skipped: [],
      position: null,
      delay_minutes: 0,
      riders: {},
      children: {},
      rides: {},
      listed: [],
      near_sent: {},
      late_sent: false,
    };
    await loadChildren(kv, trip);
    const alerts = nearAlerts(trip);
    await writeTrip(kv, trip);
    return { trip, alerts };
  });
}

function changeTrip(
  kv: KVNamespace,
  routeId: string,
  change: (trip: BusTrip, route: BusRoute) => Promise<TripAlert[] | NoTrip> | TripAlert[] | NoTrip,
): Promise<Changed | NoTrip> {
  return lockTrip(routeId, async () => {
    const trip = await readTrip(kv, routeId);
    const route = await getRoute(kv, routeId);
    if (!isRunning(trip) || !route) return { error: 'NO_TRIP' as const };
    const alerts = await change(trip, route);
    if ('error' in alerts) return alerts;
    await writeTrip(kv, trip);
    return { trip, alerts };
  });
}

export const recordPosition = (
  kv: KVNamespace,
  routeId: string,
  position: StopLocation & { accuracy: number | null },
) =>
  changeTrip(kv, routeId, (trip, route) => {
    move(trip, position, Date.now());
    return [...nearAlerts(trip), ...lateAlert(trip, route)];
  });

/** The driver's own tap, for a stop without a place on the map or a phone without a signal. */
export const markReached = (kv: KVNamespace, routeId: string, stopId: string) =>
  changeTrip(kv, routeId, (trip, route) => {
    const index = trip.stops.findIndex((s, i) => i >= trip.next && s.id === stopId);
    if (index < 0) return { error: 'NOT_FOUND' };
    reach(trip, index, Date.now());
    return [...nearAlerts(trip), ...lateAlert(trip, route)];
  });

/** In place of a stop: the children get on at school in the afternoon. */
export const SCHOOL = 'school';

/** A stop's children get on in the morning and off in the afternoon; at school they get on. */
const isDropList = (trip: BusTrip, place: string) => trip.direction === 'afternoon' && place !== SCHOOL;

const childrenAt = (trip: BusTrip, place: string) =>
  Object.keys(trip.children).filter((id) => place === SCHOOL || trip.children[id]!.stop_id === place);

/** The bus has been there, so a child without a tick did not get on. */
const wasAt = (trip: BusTrip, place: string) =>
  place === SCHOOL || (!trip.skipped.includes(place) && trip.stops.findIndex((s) => s.id === place) < trip.next);

function gotOff(ride: Ride | undefined, now: string): Ride {
  return { state: 'off', on_at: ride?.on_at ?? null, off_at: now, missed_at: null };
}

const byState = (rides: [id: string, ride: Ride][], state: Ride['state']) =>
  rides.filter(([, r]) => r.state === state).map(([id]) => id);

/**
 * F51 — the driver's list for one place, sent once everyone is ticked; sent again to correct it.
 * The whole list at once, so a wrong tap is not told to a family, and only changes are.
 */
export const sendList = (kv: KVNamespace, routeId: string, place: string, ticked: string[]) =>
  changeTrip(kv, routeId, async (trip) => {
    const known = place === SCHOOL ? trip.direction === 'afternoon' : trip.stops.some((s) => s.id === place);
    if (!known || ticked.some((id) => !trip.children[id])) return { error: 'NOT_FOUND' };
    const now = new Date().toISOString();
    const drop = isDropList(trip, place);
    const collected = await gone(kv, trip.direction);
    const changed: [id: string, ride: Ride][] = [];

    for (const id of new Set([...childrenAt(trip, place), ...ticked])) {
      const ride = trip.rides[id];
      const rider = trip.children[id]!;
      let next: Ride | null = null;
      if (ticked.includes(id)) {
        if (drop) next = ride?.state === 'off' ? null : gotOff(ride, now);
        else if (ride?.state !== 'on' && ride?.state !== 'off') {
          next = { state: 'on', on_at: now, off_at: null, missed_at: null };
        }
      } else if (drop) {
        // Marked as off by mistake: the child is still on the bus.
        if (ride?.state === 'off') next = { ...ride, state: 'on', on_at: ride.on_at ?? now, off_at: null };
      } else if (ride?.state === 'on' || (!ride && wasAt(trip, place))) {
        // Leave may have been approved, or the child collected, since the trip started.
        if (ride) next = { state: 'missed', on_at: null, off_at: null, missed_at: now };
        else if (rider.expected && (await isExpected(kv, id, trip.direction, collected))) {
          next = { state: 'missed', on_at: null, off_at: null, missed_at: now };
        }
      }
      if (next) changed.push([id, next]);
    }

    for (const [id, ride] of changed) {
      const rider = trip.children[id]!;
      trip.rides[id] = ride;
      // Came after all, although not expected: the family now wants to hear about this bus.
      const list = (trip.riders[rider.stop_id] ??= []);
      if (!list.includes(id)) list.push(id);
    }
    if (wasAt(trip, place) && !trip.listed.includes(place)) trip.listed.push(place);
    const stopName = (id: string) => trip.stops.find((s) => s.id === trip.children[id]!.stop_id)?.name ?? '';
    await Promise.all(changed.map(([id, ride]) => saveRide(kv, rideRef(trip, id), ride, stopName(id))));
    const alerts: TripAlert[] = [
      { alert: 'bus_not_boarded', students: byState(changed, 'missed') },
      { alert: 'bus_on', students: byState(changed, 'on') },
      { alert: 'bus_off', students: byState(changed, 'off') },
    ];
    return alerts.filter((a) => a.students.length > 0);
  });

export const reportTrip = (kv: KVNamespace, routeId: string, report: DriverReport) =>
  changeTrip(kv, routeId, async (trip, route): Promise<TripAlert[]> => {
    const before = trip.skipped;
    const wasNormal = route.service_status === 'normal';
    if (report.kind === 'route_changed') {
      // A stop the bus has already been to cannot be left out any more.
      const coming = trip.stops.slice(trip.next).map((s) => s.id);
      const kept = before.filter((id) => !coming.includes(id));
      trip.skipped = [...kept, ...coming.filter((id) => report.skipped.includes(id))];
    } else if (report.kind === 'normal') {
      trip.skipped = [];
    }
    const minutes = report.kind === 'late' ? report.minutes : null;
    if (report.kind === 'late') trip.delay_minutes = report.minutes;
    const status = report.kind === 'late' ? 'delayed' : report.kind;
    const same = route.service_status === status && (route.status_minutes ?? null) === minutes;
    if (!same || route.status_note) await setStatus(kv, route, status, minutes);

    const nowSkipped = ridersOf(trip, trip.stops.filter((s) => trip.skipped.includes(s.id) && !before.includes(s.id)));
    const back = ridersOf(trip, trip.stops.filter((s) => before.includes(s.id) && !trip.skipped.includes(s.id)));
    const told = new Set([...nowSkipped, ...back]);
    const others = concerned(trip).filter((id) => !told.has(id));
    const general =
      report.kind === 'late'
        ? 'bus_delayed'
        : report.kind === 'breakdown'
          ? 'bus_breakdown'
          : report.kind === 'normal'
            ? 'bus_normal'
            : 'bus_route_changed';
    // "Normal again" is news only after something was wrong.
    const tell = !same && !(report.kind === 'normal' && wasNormal);
    const all: TripAlert[] = [
      { alert: 'bus_stop_skipped', students: nowSkipped },
      { alert: 'bus_stop_back', students: back },
      ...(tell ? [{ alert: general, students: others } as TripAlert] : []),
      // Leaving out a stop brings the bus nearer to the ones after it.
      ...nearAlerts(trip),
    ];
    return all.filter((a) => a.students.length > 0);
  });

/**
 * F51 — not while a child is still marked as on the bus: nobody may be left behind in it.
 * `all_off`: at school in the morning everyone gets off together. `force`: the office ends it.
 */
export const endTrip = (kv: KVNamespace, routeId: string, how: 'all_off' | 'force' | null = null) =>
  changeTrip(kv, routeId, async (trip, route) => {
    const left = aboard(trip);
    const arrived = how === 'all_off' && trip.direction === 'morning' ? left : [];
    if (left.length > arrived.length && how !== 'force') return { error: 'CHILDREN_ON_BUS' };
    const now = new Date().toISOString();
    await Promise.all(arrived.map((id) => saveRide(kv, rideRef(trip, id), gotOff(trip.rides[id], now), '')));
    trip.ended_at = now;
    trip.position = null;
    trip.riders = {};
    trip.children = {};
    trip.rides = {};
    await clearDriverStatus(kv, route, true);
    return arrived.length > 0 ? [{ alert: 'bus_at_school', students: arrived }] : [];
  });

// --- Views ---

export const mapConfig = (env: Pick<Env, 'MAP_TILE_URL' | 'MAP_CREDIT'>) => ({
  tiles: env.MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  credit: env.MAP_CREDIT ?? '© OpenStreetMap contributors',
});

type StopState = 'reached' | 'next' | 'ahead' | 'skipped';

function tripView(trip: BusTrip) {
  const running = isRunning(trip);
  const coming = ahead(trip);
  return {
    direction: trip.direction,
    running,
    started_at: trip.started_at,
    ended_at: trip.ended_at,
    position: running ? trip.position : null,
    delay_minutes: trip.delay_minutes,
    stops: trip.stops.map((s, i) => {
      const state: StopState = trip.skipped.includes(s.id)
        ? 'skipped'
        : i < trip.next
          ? 'reached'
          : s.id === coming[0]?.id
            ? 'next'
            : 'ahead';
      return { id: s.id, name: s.name, time: s.time, location: s.location, state };
    }),
  };
}

const startedToday = (trip: BusTrip) => dayOf(trip.started_at) === dayOf(Date.now());

const statusView = (route: BusRoute) => ({
  service_status: route.service_status,
  status_note: route.status_note,
  status_minutes: route.status_minutes ?? null,
  status_updated_at: route.status_updated_at,
});

const childRows = (trip: BusTrip, place: string) =>
  childrenAt(trip, place)
    .map((id) => {
      const { name, class_label, expected } = trip.children[id]!;
      return { id, name, class_label, expected, state: trip.rides[id]?.state ?? null };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

/** The driver sees names and classes only during the trip (F51), and never why a child does not come. */
export async function driverView(kv: KVNamespace, route: BusRoute) {
  const [trip, fresh, sos, office_phone] = await Promise.all([
    readTrip(kv, route.id),
    getRoute(kv, route.id),
    getSos(kv, route.id),
    getOfficePhone(kv),
  ]);
  const current = isRunning(trip) ? trip : null;
  return {
    office_phone,
    sos: sos && { at: sos.at, cancelled_at: sos.cancelled_at, handled_at: sos.handled_at },
    route: { id: route.id, name: route.name, ...statusView(fresh ?? route) },
    stop_count: route.stops.length,
    trip: current && {
      ...tripView(current),
      on_bus: aboard(current).length,
      school_listed: current.listed.includes(SCHOOL),
      stops: tripView(current).stops.map((s) => ({
        ...s,
        listed: current.listed.includes(s.id),
        children: childRows(current, s.id),
      })),
    },
  };
}

export async function adminLiveView(env: Env) {
  const routes = (await listRoutes(env.KV)).filter((r) => r.active);
  const trips = await Promise.all(routes.map((r) => readTrip(env.KV, r.id)));
  return {
    map: mapConfig(env),
    data: routes.map((r, i) => {
      const trip = trips[i];
      return {
        id: r.id,
        name: r.name,
        ...statusView(r),
        driver_link_at: r.driver_link?.created_at ?? null,
        trip: trip && startedToday(trip) ? { ...tripView(trip), boarding: isRunning(trip) ? boardingCount(trip) : null } : null,
      };
    }),
    office_phone: await getOfficePhone(env.KV),
  };
}

function boardingCount(trip: BusTrip) {
  const count = (state: Ride['state']) => Object.values(trip.rides).filter((r) => r.state === state).length;
  const waiting = (trip.direction === 'morning' ? trip.stops : []).filter(
    (s) => wasAt(trip, s.id) && !trip.listed.includes(s.id) && (trip.riders[s.id]?.length ?? 0) > 0,
  );
  return {
    children: Object.values(trip.children).filter((c) => c.expected).length,
    on: count('on'),
    off: count('off'),
    missed: count('missed'),
    /** Stops the bus left without the driver sending the list. */
    not_listed: waiting.map((s) => s.name),
  };
}

/** F51 — one route on one day, for the office. Children not marked yet are shown during the trip. */
export async function boardingOfDay(kv: KVNamespace, route: BusRoute, date: string) {
  const [marked, trip] = await Promise.all([ridesOfDay(kv, date, route.id), readTrip(kv, route.id)]);
  const running = isRunning(trip) && dayOf(trip.started_at) === date ? trip : null;
  const rows = marked.map((m) => ({ ...m, ride: m.ride as Ride | null, expected: true }));
  for (const [student_id, child] of Object.entries(running?.children ?? {})) {
    if (marked.some((m) => m.student_id === student_id && m.direction === running!.direction)) continue;
    rows.push({ direction: running!.direction, student_id, ride: null, expected: child.expected });
  }
  const labels = new Map(
    await Promise.all(
      [...new Set(rows.map((r) => r.student_id))].map(
        async (id) => [id, { ...(await studentLabel(kv, id)), place: await activeEnrolment(kv, id) }] as const,
      ),
    ),
  );
  return rows
    .map(({ direction, student_id, ride, expected }) => {
      const { place, ...student } = labels.get(student_id)!;
      const stop = place?.route_id === route.id ? route.stops.find((s) => s.id === place.stop_id) : undefined;
      return { direction, student, stop_name: stop?.name ?? null, expected, ride };
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name));
}

/** F51 — what waits for the office on every page: calls for help, and children who did not get on. */
export async function officeAlertsView(kv: KVNamespace) {
  const { sos, missed } = await openBusAlerts(kv);
  const routeName = async (id: string) => (await getRoute(kv, id))?.name ?? '';
  return {
    sos: await Promise.all(
      sos.map(async (s) => {
        const trip = await readTrip(kv, s.route_id);
        const latest = isRunning(trip) ? trip.position : null;
        return {
          route_id: s.route_id,
          route_name: await routeName(s.route_id),
          at: s.at,
          cancelled_at: s.cancelled_at,
          position: latest ? { lat: latest.lat, lng: latest.lng } : s.position,
        };
      }),
    ),
    missed: await Promise.all(
      missed.map(async (m) => ({
        ...m,
        student: await studentLabel(kv, m.student_id),
        route_name: await routeName(m.route_id),
      })),
    ),
  };
}

/** F51 — for a call for help: where the bus was last seen. */
export async function lastPosition(kv: KVNamespace, routeId: string): Promise<StopLocation | null> {
  const trip = await readTrip(kv, routeId);
  return isRunning(trip) && trip.position ? { lat: trip.position.lat, lng: trip.position.lng } : null;
}

type ParentFail = { ok: false; code: 'NOT_SET' | 'NOT_FOUND' | 'FROZEN' | 'NOT_LINKED' | 'NOT_ENROLLED' };

/** Only for a child on this bus, and only while it is on the road. */
export async function parentLiveView(
  env: Env,
  userId: string,
  studentId: string | null,
): Promise<{ ok: true; data: unknown } | ParentFail> {
  if (!studentId) return { ok: false, code: 'NOT_SET' };
  const access = await linkedContactStudentView(env.KV, userId, studentId);
  if (!access.ok) return { ok: false, code: access.code };
  const place = await activeEnrolment(env.KV, studentId);
  const route = place && (await getRoute(env.KV, place.route_id));
  if (!place || !route) return { ok: false, code: 'NOT_ENROLLED' };
  const [trip, push, rides] = await Promise.all([
    readTrip(env.KV, route.id),
    getPushUser(env.KV, userId),
    ridesToday(env.KV, route.id, studentId),
  ]);
  const today = trip && startedToday(trip) ? trip : null;
  return {
    ok: true,
    data: {
      map: mapConfig(env),
      near_stops: push.bus_stops,
      rides,
      route: { id: route.id, name: route.name, ...statusView(route) },
      stop: route.stops.find((s) => s.id === place.stop_id)?.location ?? null,
      trip: today && { ...tripView(today), child: childView(today, place.stop_id) },
    },
  };
}

/** F48 — the short version for the home page. Null for a child who is not on the bus. */
export async function busToday(kv: KVNamespace, studentId: string) {
  const place = await activeEnrolment(kv, studentId);
  const route = place && (await getRoute(kv, place.route_id));
  if (!place || !route) return null;
  const [trip, rides] = await Promise.all([readTrip(kv, route.id), ridesToday(kv, route.id, studentId)]);
  const direction = rides.afternoon ? ('afternoon' as const) : ('morning' as const);
  const stop = route.stops.find((s) => s.id === place.stop_id);
  return {
    route_name: route.name,
    service_status: route.service_status,
    stop_name: stop?.name ?? '',
    pickup_time: stop?.pickup_time ?? null,
    drop_time: stop?.drop_time ?? null,
    /** F51 — the last thing marked today. */
    ride: rides[direction] && { direction, ...rides[direction] },
    trip: trip && isRunning(trip) && startedToday(trip)
      ? { direction: trip.direction, skipped: trip.skipped.includes(place.stop_id), ...childView(trip, place.stop_id) }
      : null,
  };
}

function childView(trip: BusTrip, stopId: string) {
  const index = trip.stops.findIndex((s) => s.id === stopId);
  const stop = trip.stops[index];
  const away = ahead(trip).findIndex((s) => s.id === stopId) + 1;
  return {
    stop_id: stopId,
    /** null when the bus has been there, leaves it out, or the stop was added after the start. */
    stops_away: away || null,
    expected: away && stop?.time ? toTime(toMinutes(stop.time) + trip.delay_minutes) : null,
  };
}
