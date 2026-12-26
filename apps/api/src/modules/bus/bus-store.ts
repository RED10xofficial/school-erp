/**
 * F15 — bus roster and requests (KV): routes, named stops with times, who rides which stop, and
 * family requests the office approves. A stop may have a place on the map (F44). A family may add a
 * rough place to a request (F60); it is kept apart from it and goes when the office has answered.
 * The bus on the road is in trip-store.ts.
 *
 * Writes that touch one student's bus place or requests run under `withStudentLock`, so two
 * guardians sending the same stop request at once still end with one open request (AC 7).
 * ponytail: like the F14 due lock, this serialises inside one Worker isolate only.
 */
import { z } from 'zod';

import { deleteRecords, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import { countStudentRides } from './boarding-store';
import { getFleet, routeForFamilies } from './fleet-store';
import {
  findLinkedContactByUserId,
  getClass,
  getDivision,
  getStudent,
  linkedContactStudentView,
} from '../roster/roster-store';

export type BusServiceStatus = 'normal' | 'delayed' | 'breakdown' | 'route_changed' | 'not_running';

export const locationBody = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
export type StopLocation = z.infer<typeof locationBody>;

export type BusStop = {
  id: string;
  name: string;
  /** HH:MM, India time; null when not set yet. */
  pickup_time: string | null;
  drop_time: string | null;
  /** F44 — set by the office on the map. */
  location?: StopLocation | null;
};

export type BusRoute = {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  service_status: BusServiceStatus;
  status_note: string | null;
  status_updated_at: string | null;
  /** F44 — how late, when the driver said so. */
  status_minutes?: number | null;
  /** F44 — a driver's word ends with the trip; the office's stays. */
  status_by?: 'driver' | null;
  /** F44 — the hash of the key in the driver's private link. */
  driver_link?: { hash: string; created_at: string } | null;
  stops: BusStop[];
  created_at: string;
  updated_at: string | null;
};

export type BusEnrolment = {
  student_id: string;
  route_id: string;
  stop_id: string;
  status: 'active' | 'ended';
  started_on: string;
  ended_on: string | null;
  ended_reason: string | null;
  updated_at: string;
  updated_by_user_id: string;
};

export type BusRequestType = 'join' | 'change_stop' | 'change_route' | 'new_stop' | 'leave';
export type BusRequestStatus =
  | 'open'
  /** F60 — the office offers a stop; the place changes only when a guardian accepts. */
  | 'offered'
  | 'approved'
  | 'rejected'
  | 'declined'
  | 'expired'
  | 'superseded';

export const offerBody = z.object({
  /** For information: the office still enters what is due under Fees. */
  fee: z
    .object({ amount: z.number().int().min(0).max(200_000), per: z.enum(['month', 'term', 'year']) })
    .nullable()
    .default(null),
  answer_by: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type BusOffer = z.infer<typeof offerBody>;

export type BusRequest = {
  id: string;
  student_id: string;
  type: BusRequestType;
  route_id: string | null;
  stop_id: string | null;
  /** Join: area / landmark. New stop: the stop the family asks for. */
  place_text: string | null;
  note: string | null;
  /** Dedupe key: one open request per student and stop (AC 7). */
  target_key: string;
  status: BusRequestStatus;
  requested_by_linked_contact_ids: string[];
  created_at: string;
  decided_at: string | null;
  decided_by_user_id: string | null;
  decision_note: string | null;
  /** F60 — kept after the answer, so that the family can look up what was agreed. */
  offer?: BusOffer;
};

const P = {
  route: (id: string) => `bus:route:${id}`,
  allRouteIds: 'bus:all-route-ids',
  enrolment: (studentId: string) => `bus:enrol:${studentId}`,
  pastEnrolments: (studentId: string) => `bus:enrol-past:${studentId}`,
  activeStudentIds: 'bus:active-student-ids',
  request: (id: string) => `bus:request:${id}`,
  allRequestIds: 'bus:all-request-ids',
  studentRequestIds: (studentId: string) => `bus:student:${studentId}:request-ids`,
  /** F60 — the rough place a family put on the map. KV deletes it after 90 days, answered or not. */
  requestPlace: (id: string) => `bus:request-place:${id}`,
};

const PLACE_TTL_S = 90 * 24 * 60 * 60;
/** About 110 metres: enough to plan a stop, too little to find the house. */
const roughly = (n: number) => Math.round(n * 1000) / 1000;
const MAX_ANSWER_DAYS = 30;

const DRIVER_STATUS_MS = 12 * 60 * 60_000;
export const NAME_MAX = 80;
export const TEXT_MAX = 300;
const REQUEST_TYPES: BusRequestType[] = ['join', 'change_stop', 'change_route', 'new_stop', 'leave'];
const SERVICE_STATUSES: BusServiceStatus[] = ['normal', 'delayed', 'breakdown', 'route_changed', 'not_running'];

type Fail<C extends string> = { ok: false; code: C; message?: string };

const studentLocks = new Map<string, Promise<unknown>>();

export async function withStudentLock<T>(studentId: string, fn: () => Promise<T>): Promise<T> {
  const previous = studentLocks.get(studentId) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(fn);
  studentLocks.set(studentId, run);
  try {
    return await run;
  } finally {
    if (studentLocks.get(studentId) === run) studentLocks.delete(studentId);
  }
}

/** Typed reads skip the per-request cache, so a write that waited on a lock sees fresh data. */
async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key, { type: 'text' });
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed ? trimmed.slice(0, max) : null;
}

function validTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** null/'' clears a time; anything else must be HH:MM. */
function parseTime(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value == null || value === '') return { ok: true, value: null };
  return validTime(value) ? { ok: true, value } : { ok: false };
}

/** undefined: not sent. null: taken off the map. */
function parseLocation(value: unknown): { ok: true; value: StopLocation | null | undefined } | { ok: false } {
  if (value == null) return { ok: true, value: value as null | undefined };
  const parsed = locationBody.safeParse(value);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false };
}

function todayIst(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

// --- Routes and stops (admin) ---

export async function getRoute(kv: KVNamespace, routeId: string): Promise<BusRoute | null> {
  const route = await getJson<BusRoute>(kv, P.route(routeId));
  // F44 — a trip nobody ended must not leave the driver's "late" standing for the next day.
  const old = Date.now() - Date.parse(route?.status_updated_at ?? '') > DRIVER_STATUS_MS;
  return route?.status_by === 'driver' && old
    ? { ...route, service_status: 'normal', status_note: null, status_minutes: null, status_by: null }
    : route;
}

export const saveRoute = (kv: KVNamespace, route: BusRoute) => putJson(kv, P.route(route.id), route);

export async function listRoutes(kv: KVNamespace): Promise<BusRoute[]> {
  const ids = (await getJson<string[]>(kv, P.allRouteIds)) ?? [];
  const rows = await Promise.all(ids.map((id) => getRoute(kv, id)));
  return rows.filter((r): r is BusRoute => r != null);
}

async function routeNameTaken(kv: KVNamespace, name: string, exceptId?: string): Promise<boolean> {
  const lower = name.toLowerCase();
  return (await listRoutes(kv)).some((r) => r.id !== exceptId && r.name.toLowerCase() === lower);
}

export async function createRoute(
  kv: KVNamespace,
  input: { name?: unknown; description?: unknown },
): Promise<{ ok: true; route: BusRoute } | Fail<'UNPROCESSABLE' | 'CONFLICT'>> {
  const name = cleanText(input.name, NAME_MAX);
  if (!name) return { ok: false, code: 'UNPROCESSABLE', message: 'Route name is required' };
  if (await routeNameTaken(kv, name)) {
    return { ok: false, code: 'CONFLICT', message: 'A route with this name already exists' };
  }
  const route: BusRoute = {
    id: newId('busr'),
    name,
    description: cleanText(input.description, TEXT_MAX),
    active: true,
    service_status: 'normal',
    status_note: null,
    status_updated_at: null,
    stops: [],
    created_at: new Date().toISOString(),
    updated_at: null,
  };
  await putJson(kv, P.route(route.id), route);
  const ids = (await getJson<string[]>(kv, P.allRouteIds)) ?? [];
  ids.push(route.id);
  await putJson(kv, P.allRouteIds, ids);
  return { ok: true, route };
}

export async function updateRoute(
  kv: KVNamespace,
  routeId: string,
  patch: {
    name?: unknown;
    description?: unknown;
    active?: unknown;
    service_status?: unknown;
    status_note?: unknown;
  },
): Promise<{ ok: true; route: BusRoute } | Fail<'NOT_FOUND' | 'UNPROCESSABLE' | 'CONFLICT'>> {
  const route = await getRoute(kv, routeId);
  if (!route) return { ok: false, code: 'NOT_FOUND' };

  if (patch.name !== undefined) {
    const name = cleanText(patch.name, NAME_MAX);
    if (!name) return { ok: false, code: 'UNPROCESSABLE', message: 'Route name is required' };
    if (await routeNameTaken(kv, name, route.id)) {
      return { ok: false, code: 'CONFLICT', message: 'A route with this name already exists' };
    }
    route.name = name;
  }
  if (patch.description !== undefined) route.description = cleanText(patch.description, TEXT_MAX);
  if (patch.active !== undefined) {
    if (typeof patch.active !== 'boolean') {
      return { ok: false, code: 'UNPROCESSABLE', message: 'active must be true or false' };
    }
    if (!patch.active && route.active) {
      const riders = await ridersOnRoute(kv, route.id);
      if (riders.length > 0) {
        return {
          ok: false,
          code: 'CONFLICT',
          message: 'Move or end the students on this route before turning it off',
        };
      }
    }
    route.active = patch.active;
  }
  if (patch.service_status !== undefined || patch.status_note !== undefined) {
    if (patch.service_status !== undefined) {
      if (!SERVICE_STATUSES.includes(patch.service_status as BusServiceStatus)) {
        return { ok: false, code: 'UNPROCESSABLE', message: 'Unknown service status' };
      }
      route.service_status = patch.service_status as BusServiceStatus;
    }
    if (patch.status_note !== undefined) route.status_note = cleanText(patch.status_note, TEXT_MAX);
    // Back to normal clears an old delay note unless a new one is given.
    if (route.service_status === 'normal' && patch.status_note === undefined) route.status_note = null;
    route.status_updated_at = new Date().toISOString();
    route.status_minutes = null;
    route.status_by = null;
  }
  route.updated_at = new Date().toISOString();
  await putJson(kv, P.route(route.id), route);
  return { ok: true, route };
}

export async function addStop(
  kv: KVNamespace,
  routeId: string,
  input: { name?: unknown; pickup_time?: unknown; drop_time?: unknown; location?: unknown },
): Promise<{ ok: true; route: BusRoute; stop: BusStop } | Fail<'NOT_FOUND' | 'UNPROCESSABLE' | 'CONFLICT'>> {
  const route = await getRoute(kv, routeId);
  if (!route) return { ok: false, code: 'NOT_FOUND' };
  const name = cleanText(input.name, NAME_MAX);
  if (!name) return { ok: false, code: 'UNPROCESSABLE', message: 'Stop name is required' };
  if (route.stops.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, code: 'CONFLICT', message: 'This route already has a stop with this name' };
  }
  const pickup = parseTime(input.pickup_time);
  const drop = parseTime(input.drop_time);
  if (!pickup.ok || !drop.ok) return { ok: false, code: 'UNPROCESSABLE', message: 'Times must be HH:MM' };
  const location = parseLocation(input.location);
  if (!location.ok) return { ok: false, code: 'UNPROCESSABLE', message: 'Unknown place on the map' };
  const stop: BusStop = {
    id: newId('buss'),
    name,
    pickup_time: pickup.value,
    drop_time: drop.value,
    ...(location.value ? { location: location.value } : {}),
  };
  route.stops.push(stop);
  route.updated_at = new Date().toISOString();
  await putJson(kv, P.route(route.id), route);
  return { ok: true, route, stop };
}

export async function updateStop(
  kv: KVNamespace,
  routeId: string,
  stopId: string,
  patch: { name?: unknown; pickup_time?: unknown; drop_time?: unknown; location?: unknown; move?: unknown },
): Promise<{ ok: true; route: BusRoute } | Fail<'NOT_FOUND' | 'UNPROCESSABLE' | 'CONFLICT'>> {
  const route = await getRoute(kv, routeId);
  if (!route) return { ok: false, code: 'NOT_FOUND' };
  const index = route.stops.findIndex((s) => s.id === stopId);
  if (index < 0) return { ok: false, code: 'NOT_FOUND', message: 'Stop not found' };
  const stop = route.stops[index]!;

  if (patch.name !== undefined) {
    const name = cleanText(patch.name, NAME_MAX);
    if (!name) return { ok: false, code: 'UNPROCESSABLE', message: 'Stop name is required' };
    if (route.stops.some((s) => s.id !== stopId && s.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, code: 'CONFLICT', message: 'This route already has a stop with this name' };
    }
    stop.name = name;
  }
  if (patch.pickup_time !== undefined) {
    const t = parseTime(patch.pickup_time);
    if (!t.ok) return { ok: false, code: 'UNPROCESSABLE', message: 'Times must be HH:MM' };
    stop.pickup_time = t.value;
  }
  if (patch.drop_time !== undefined) {
    const t = parseTime(patch.drop_time);
    if (!t.ok) return { ok: false, code: 'UNPROCESSABLE', message: 'Times must be HH:MM' };
    stop.drop_time = t.value;
  }
  const location = parseLocation(patch.location);
  if (!location.ok) return { ok: false, code: 'UNPROCESSABLE', message: 'Unknown place on the map' };
  if (location.value !== undefined) stop.location = location.value;
  if (patch.move !== undefined) {
    if (patch.move !== 'up' && patch.move !== 'down') {
      return { ok: false, code: 'UNPROCESSABLE', message: 'move must be up or down' };
    }
    const target = patch.move === 'up' ? index - 1 : index + 1;
    if (target >= 0 && target < route.stops.length) {
      route.stops[index] = route.stops[target]!;
      route.stops[target] = stop;
    }
  }
  route.updated_at = new Date().toISOString();
  await putJson(kv, P.route(route.id), route);
  return { ok: true, route };
}

export async function removeStop(
  kv: KVNamespace,
  routeId: string,
  stopId: string,
): Promise<{ ok: true; route: BusRoute } | Fail<'NOT_FOUND' | 'CONFLICT'>> {
  const route = await getRoute(kv, routeId);
  if (!route) return { ok: false, code: 'NOT_FOUND' };
  if (!route.stops.some((s) => s.id === stopId)) return { ok: false, code: 'NOT_FOUND', message: 'Stop not found' };
  const riders = await ridersOnRoute(kv, routeId);
  if (riders.some((r) => r.stop_id === stopId)) {
    return { ok: false, code: 'CONFLICT', message: 'Move the students at this stop before removing it' };
  }
  const requests = await listRequests(kv, 'open');
  if (requests.some((r) => r.stop_id === stopId)) {
    return { ok: false, code: 'CONFLICT', message: 'An open request asks for this stop; decide it first' };
  }
  route.stops = route.stops.filter((s) => s.id !== stopId);
  route.updated_at = new Date().toISOString();
  await putJson(kv, P.route(route.id), route);
  return { ok: true, route };
}

// --- Enrolment (who rides where) ---

export async function getEnrolment(kv: KVNamespace, studentId: string): Promise<BusEnrolment | null> {
  return getJson<BusEnrolment>(kv, P.enrolment(studentId));
}

export async function activeEnrolment(kv: KVNamespace, studentId: string): Promise<BusEnrolment | null> {
  const row = await getEnrolment(kv, studentId);
  return row?.status === 'active' ? row : null;
}

export async function listActiveEnrolments(kv: KVNamespace): Promise<BusEnrolment[]> {
  const ids = (await getJson<string[]>(kv, P.activeStudentIds)) ?? [];
  const rows = await Promise.all(ids.map((id) => activeEnrolment(kv, id)));
  return rows.filter((r): r is BusEnrolment => r != null);
}

async function ridersOnRoute(kv: KVNamespace, routeId: string): Promise<BusEnrolment[]> {
  return (await listActiveEnrolments(kv)).filter((r) => r.route_id === routeId);
}

async function checkStop(
  kv: KVNamespace,
  routeId: unknown,
  stopId: unknown,
): Promise<{ ok: true; route: BusRoute; stop: BusStop } | Fail<'UNPROCESSABLE'>> {
  if (typeof routeId !== 'string' || typeof stopId !== 'string') {
    return { ok: false, code: 'UNPROCESSABLE', message: 'Choose a route and a stop' };
  }
  const route = await getRoute(kv, routeId);
  if (!route || !route.active) return { ok: false, code: 'UNPROCESSABLE', message: 'Route not found or turned off' };
  const stop = route.stops.find((s) => s.id === stopId);
  if (!stop) return { ok: false, code: 'UNPROCESSABLE', message: 'Stop is not on this route' };
  return { ok: true, route, stop };
}

/** Put a student on a route/stop (new place or a move). Caller holds the student lock. */
async function writeEnrolment(
  kv: KVNamespace,
  studentId: string,
  routeId: string,
  stopId: string,
  userId: string,
): Promise<BusEnrolment> {
  const current = await getEnrolment(kv, studentId);
  const now = new Date().toISOString();
  if (current && current.status === 'ended') {
    const past = (await getJson<BusEnrolment[]>(kv, P.pastEnrolments(studentId))) ?? [];
    past.unshift(current);
    await putJson(kv, P.pastEnrolments(studentId), past);
  }
  const keepStart = current?.status === 'active';
  const row: BusEnrolment = {
    student_id: studentId,
    route_id: routeId,
    stop_id: stopId,
    status: 'active',
    started_on: keepStart ? current!.started_on : todayIst(),
    ended_on: null,
    ended_reason: null,
    updated_at: now,
    updated_by_user_id: userId,
  };
  await putJson(kv, P.enrolment(studentId), row);
  const ids = (await getJson<string[]>(kv, P.activeStudentIds)) ?? [];
  if (!ids.includes(studentId)) {
    ids.push(studentId);
    await putJson(kv, P.activeStudentIds, ids);
  }
  return row;
}

/** AC 8 — leaving transport mid-term ends the place; requests stay on record read-only. */
async function endEnrolment(
  kv: KVNamespace,
  studentId: string,
  reason: string | null,
  userId: string,
): Promise<BusEnrolment | null> {
  const current = await activeEnrolment(kv, studentId);
  if (!current) return null;
  const ended: BusEnrolment = {
    ...current,
    status: 'ended',
    ended_on: todayIst(),
    ended_reason: reason,
    updated_at: new Date().toISOString(),
    updated_by_user_id: userId,
  };
  await putJson(kv, P.enrolment(studentId), ended);
  const ids = (await getJson<string[]>(kv, P.activeStudentIds)) ?? [];
  await putJson(
    kv,
    P.activeStudentIds,
    ids.filter((id) => id !== studentId),
  );
  return ended;
}

export async function assignStudent(
  kv: KVNamespace,
  studentId: string,
  input: { route_id?: unknown; stop_id?: unknown },
  userId: string,
): Promise<{ ok: true; enrolment: BusEnrolment; superseded: string[] } | Fail<'NOT_FOUND' | 'UNPROCESSABLE'>> {
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: 'NOT_FOUND', message: 'Student not found' };
  const checked = await checkStop(kv, input.route_id, input.stop_id);
  if (!checked.ok) return checked;
  return withStudentLock(studentId, async () => {
    const enrolment = await writeEnrolment(kv, studentId, checked.route.id, checked.stop.id, userId);
    // A direct move by the office answers any open change requests for this child.
    const superseded = await closeOpenRequests(kv, studentId, userId, 'Bus place set by the office', [
      'join',
      'change_stop',
      'change_route',
      'new_stop',
    ]);
    return { ok: true as const, enrolment, superseded };
  });
}

export async function endStudentTransport(
  kv: KVNamespace,
  studentId: string,
  reason: unknown,
  userId: string,
): Promise<{ ok: true; enrolment: BusEnrolment; superseded: string[] } | Fail<'NOT_FOUND'>> {
  return withStudentLock(studentId, async () => {
    const ended = await endEnrolment(kv, studentId, cleanText(reason, TEXT_MAX), userId);
    if (!ended) return { ok: false as const, code: 'NOT_FOUND' as const, message: 'Student is not on the bus' };
    const superseded = await closeOpenRequests(kv, studentId, userId, 'Bus place ended by the office');
    return { ok: true as const, enrolment: ended, superseded };
  });
}

// --- Requests ---

export async function getRequest(kv: KVNamespace, requestId: string): Promise<BusRequest | null> {
  const row = await getJson<BusRequest>(kv, P.request(requestId));
  // F60 — an offer nobody answered is over after its last day.
  return row?.status === 'offered' && row.offer!.answer_by < todayIst() ? { ...row, status: 'expired' } : row;
}

/** Still waits for the office or for the family. */
const isLive = (row: BusRequest) => row.status === 'open' || row.status === 'offered';

async function studentRequests(kv: KVNamespace, studentId: string): Promise<BusRequest[]> {
  const ids = (await getJson<string[]>(kv, P.studentRequestIds(studentId))) ?? [];
  const rows = await Promise.all(ids.map((id) => getRequest(kv, id)));
  return rows.filter((r): r is BusRequest => r != null);
}

export async function listRequests(kv: KVNamespace, status: 'open' | 'all'): Promise<BusRequest[]> {
  const ids = (await getJson<string[]>(kv, P.allRequestIds)) ?? [];
  const rows = (await Promise.all(ids.map((id) => getRequest(kv, id)))).filter(
    (r): r is BusRequest => r != null,
  );
  return status === 'open' ? rows.filter(isLive) : rows;
}

async function closeOpenRequests(
  kv: KVNamespace,
  studentId: string,
  userId: string,
  note: string,
  types?: BusRequestType[],
  exceptId?: string,
): Promise<string[]> {
  const closed: string[] = [];
  for (const row of await studentRequests(kv, studentId)) {
    if (!isLive(row) || row.id === exceptId) continue;
    if (types && !types.includes(row.type)) continue;
    row.status = 'superseded';
    row.decided_at = new Date().toISOString();
    row.decided_by_user_id = userId;
    row.decision_note = note;
    await putJson(kv, P.request(row.id), row);
    await kv.delete(P.requestPlace(row.id));
    closed.push(row.id);
  }
  return closed;
}

function normalizePlace(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

type ParentFail = Fail<'NOT_SET' | 'NOT_FOUND' | 'FROZEN' | 'NOT_LINKED' | 'NOT_ENROLLED' | 'UNPROCESSABLE' | 'CONFLICT'>;

async function parentStudent(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null,
): Promise<{ ok: true; studentId: string } | ParentFail> {
  if (!activeStudentId) return { ok: false, code: 'NOT_SET' };
  const view = await linkedContactStudentView(kv, userId, activeStudentId);
  if (!view.ok) return { ok: false, code: view.code };
  return { ok: true, studentId: activeStudentId };
}

export async function createParentRequest(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null,
  input: { type?: unknown; route_id?: unknown; stop_id?: unknown; place_text?: unknown; place?: unknown; note?: unknown },
): Promise<{ ok: true; request: BusRequest; deduplicated: boolean } | ParentFail> {
  const access = await parentStudent(kv, userId, activeStudentId);
  if (!access.ok) return access; // AC 6: frozen children cannot send requests.
  const studentId = access.studentId;
  const type = input.type as BusRequestType;
  if (!REQUEST_TYPES.includes(type)) {
    return { ok: false, code: 'UNPROCESSABLE', message: 'Unknown request type' };
  }
  const lc = await findLinkedContactByUserId(kv, userId);
  if (!lc) return { ok: false, code: 'NOT_LINKED' };
  const note = cleanText(input.note, TEXT_MAX);
  const place = parseLocation(type === 'join' || type === 'new_stop' ? input.place : null);
  if (!place.ok) return { ok: false, code: 'UNPROCESSABLE', message: 'Unknown place on the map' };
  const savePlace = (requestId: string) =>
    place.value
      ? kv.put(
          P.requestPlace(requestId),
          JSON.stringify({ lat: roughly(place.value.lat), lng: roughly(place.value.lng) }),
          { expirationTtl: PLACE_TTL_S },
        )
      : undefined;

  return withStudentLock(studentId, async () => {
    const enrolment = await activeEnrolment(kv, studentId);
    let routeId: string | null = null;
    let stopId: string | null = null;
    let placeText: string | null = null;
    let targetKey: string;

    if (type === 'join') {
      if (enrolment) return { ok: false as const, code: 'CONFLICT' as const, message: 'Already on the bus' };
      placeText = cleanText(input.place_text, TEXT_MAX);
      if (!placeText) {
        return { ok: false as const, code: 'UNPROCESSABLE' as const, message: 'Tell us your area or nearest landmark' };
      }
      targetKey = 'join';
    } else {
      // Every other request is about a bus place the child already has (AC 1).
      if (!enrolment) return { ok: false as const, code: 'NOT_ENROLLED' as const };
      if (type === 'leave') {
        targetKey = 'leave';
      } else if (type === 'new_stop') {
        placeText = cleanText(input.place_text, TEXT_MAX);
        if (!placeText) {
          return { ok: false as const, code: 'UNPROCESSABLE' as const, message: 'Name the stop you need' };
        }
        targetKey = `place:${normalizePlace(placeText)}`;
      } else {
        const checked = await checkStop(kv, input.route_id, input.stop_id);
        if (!checked.ok) return checked;
        if (type === 'change_stop' && checked.route.id !== enrolment.route_id) {
          return { ok: false as const, code: 'UNPROCESSABLE' as const, message: 'Pick a stop on your current route' };
        }
        if (type === 'change_route' && checked.route.id === enrolment.route_id) {
          return { ok: false as const, code: 'UNPROCESSABLE' as const, message: 'Pick a different route' };
        }
        if (checked.stop.id === enrolment.stop_id) {
          return { ok: false as const, code: 'UNPROCESSABLE' as const, message: 'Your child already uses this stop' };
        }
        routeId = checked.route.id;
        stopId = checked.stop.id;
        targetKey = `stop:${stopId}`;
      }
    }

    // AC 7 — a second guardian asking for the same thing joins the open request.
    const existing = (await studentRequests(kv, studentId)).find(
      (r) => isLive(r) && r.target_key === targetKey,
    );
    if (existing) {
      if (existing.status === 'open') await savePlace(existing.id);
      if (!existing.requested_by_linked_contact_ids.includes(lc.id)) {
        existing.requested_by_linked_contact_ids.push(lc.id);
        await putJson(kv, P.request(existing.id), existing);
      }
      return { ok: true as const, request: existing, deduplicated: true };
    }

    const request: BusRequest = {
      id: newId('busq'),
      student_id: studentId,
      type,
      route_id: routeId,
      stop_id: stopId,
      place_text: placeText,
      note,
      target_key: targetKey,
      status: 'open',
      requested_by_linked_contact_ids: [lc.id],
      created_at: new Date().toISOString(),
      decided_at: null,
      decided_by_user_id: null,
      decision_note: null,
    };
    await putJson(kv, P.request(request.id), request);
    await savePlace(request.id);
    const mine = (await getJson<string[]>(kv, P.studentRequestIds(studentId))) ?? [];
    mine.unshift(request.id);
    await putJson(kv, P.studentRequestIds(studentId), mine);
    const all = (await getJson<string[]>(kv, P.allRequestIds)) ?? [];
    all.unshift(request.id);
    await putJson(kv, P.allRequestIds, all);
    return { ok: true as const, request, deduplicated: false };
  });
}

const PLACE_TYPES: BusRequestType[] = ['join', 'change_stop', 'change_route', 'new_stop'];

/** Whether the child can still be given this stop. Null when all is well. */
async function placeProblem(kv: KVNamespace, request: BusRequest): Promise<Fail<'CONFLICT'> | null> {
  const current = await activeEnrolment(kv, request.student_id);
  if (request.type === 'join' && current) {
    return { ok: false, code: 'CONFLICT', message: 'Student is already on the bus' };
  }
  if (request.type !== 'join' && !current) {
    return { ok: false, code: 'CONFLICT', message: 'Student is no longer on the bus' };
  }
  return null;
}

/** Changes when the stop or its times do, so nobody accepts something they have not seen. */
const offerKey = (stop: BusStop) => `${stop.id}|${stop.pickup_time ?? ''}|${stop.drop_time ?? ''}`;

/** F60 — a guardian's answer to the stop, times and fee the office offers. The first answer counts. */
export async function answerOffer(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null,
  requestId: string,
  input: { answer: 'accept' | 'decline'; key: string },
): Promise<{ ok: true; request: BusRequest } | ParentFail | Fail<'OFFER_CHANGED'>> {
  const access = await parentStudent(kv, userId, activeStudentId);
  if (!access.ok) return access;
  return withStudentLock(access.studentId, async () => {
    const request = await getRequest(kv, requestId);
    if (!request || request.student_id !== access.studentId) return { ok: false as const, code: 'NOT_FOUND' as const };
    if (request.status !== 'offered') {
      return { ok: false as const, code: 'CONFLICT' as const, message: 'This offer was already answered or is over' };
    }
    if (input.answer === 'accept') {
      const problem = await placeProblem(kv, request);
      if (problem) return problem;
      const checked = await checkStop(kv, request.route_id, request.stop_id);
      if (!checked.ok || offerKey(checked.stop) !== input.key) return { ok: false as const, code: 'OFFER_CHANGED' as const };
      await writeEnrolment(kv, request.student_id, checked.route.id, checked.stop.id, userId);
      await closeOpenRequests(kv, request.student_id, userId, OTHER_APPROVED, PLACE_TYPES, request.id);
    }
    request.status = input.answer === 'accept' ? 'approved' : 'declined';
    request.decided_at = new Date().toISOString();
    request.decided_by_user_id = userId;
    await putJson(kv, P.request(request.id), request);
    return { ok: true as const, request };
  });
}

/** F60 — a family takes the place off the map again; the request itself stays. */
export async function removeRequestPlace(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null,
  requestId: string,
): Promise<{ ok: true } | ParentFail> {
  const access = await parentStudent(kv, userId, activeStudentId);
  if (!access.ok) return access;
  const request = await getRequest(kv, requestId);
  if (request?.student_id !== access.studentId) return { ok: false, code: 'NOT_FOUND' };
  await kv.delete(P.requestPlace(requestId));
  return { ok: true };
}

/** F60 — children whose family has not answered an offer that ends on one of these days. */
export async function offersDueOn(kv: KVNamespace, days: string[]): Promise<string[]> {
  return (await listRequests(kv, 'open')).flatMap((r) =>
    r.status === 'offered' && days.includes(r.offer!.answer_by) ? [r.student_id] : [],
  );
}

const OTHER_APPROVED = 'Another request for this child was approved';

export async function decideRequest(
  kv: KVNamespace,
  requestId: string,
  input: { decision?: unknown; route_id?: unknown; stop_id?: unknown; note?: unknown; offer?: unknown },
  userId: string,
): Promise<
  | { ok: true; request: BusRequest; enrolment: BusEnrolment | null; superseded: string[] }
  | Fail<'NOT_FOUND' | 'UNPROCESSABLE' | 'CONFLICT'>
> {
  if (input.decision !== 'approve' && input.decision !== 'reject' && input.decision !== 'offer') {
    return { ok: false, code: 'UNPROCESSABLE', message: 'decision must be approve, offer or reject' };
  }
  const offer = input.decision === 'offer' ? offerBody.safeParse(input.offer) : null;
  const lastDay = new Date(Date.parse(todayIst()) + MAX_ANSWER_DAYS * 86_400_000).toISOString().slice(0, 10);
  if (offer && !(offer.success && offer.data.answer_by >= todayIst() && offer.data.answer_by <= lastDay)) {
    return { ok: false, code: 'UNPROCESSABLE', message: 'Choose a fee and a last day within 30 days' };
  }
  const first = await getRequest(kv, requestId);
  if (!first) return { ok: false, code: 'NOT_FOUND' };
  const note = cleanText(input.note, TEXT_MAX);

  return withStudentLock(first.student_id, async () => {
    const request = await getRequest(kv, requestId);
    if (!request) return { ok: false as const, code: 'NOT_FOUND' as const };
    // An offer can be taken back or made again, but only the family can turn it into a place.
    if (!isLive(request) || (request.status === 'offered' && input.decision === 'approve')) {
      return { ok: false as const, code: 'CONFLICT' as const, message: 'This request was already decided' };
    }
    let enrolment: BusEnrolment | null = null;
    let superseded: string[] = [];

    if (input.decision !== 'reject') {
      if (request.type === 'leave') {
        if (offer) return { ok: false as const, code: 'UNPROCESSABLE' as const, message: 'There is no stop to offer' };
        const current = await activeEnrolment(kv, request.student_id);
        if (!current) return { ok: false as const, code: 'CONFLICT' as const, message: 'Student is not on the bus' };
        enrolment = await endEnrolment(kv, request.student_id, note ?? 'Family asked to stop using the bus', userId);
        superseded = await closeOpenRequests(kv, request.student_id, userId, 'Bus place ended', undefined, request.id);
      } else {
        const problem = await placeProblem(kv, request);
        if (problem) return problem;
        // Join and new-stop requests carry no stop yet: the office picks one (adding it first if needed).
        const checked = await checkStop(
          kv,
          input.route_id ?? request.route_id,
          input.stop_id ?? request.stop_id,
        );
        if (!checked.ok) return checked;
        request.route_id = checked.route.id;
        request.stop_id = checked.stop.id;
        if (offer) request.offer = offer.data;
        else {
          enrolment = await writeEnrolment(kv, request.student_id, checked.route.id, checked.stop.id, userId);
          superseded = await closeOpenRequests(kv, request.student_id, userId, OTHER_APPROVED, PLACE_TYPES, request.id);
        }
      }
      request.status = offer ? 'offered' : 'approved';
    } else {
      request.status = 'rejected';
    }
    request.decided_at = new Date().toISOString();
    request.decided_by_user_id = userId;
    request.decision_note = note;
    await putJson(kv, P.request(request.id), request);
    await kv.delete(P.requestPlace(request.id));
    return { ok: true as const, request, enrolment, superseded };
  });
}

// --- Views ---

function stopView(stop: BusStop | undefined) {
  return stop ? { id: stop.id, name: stop.name, pickup_time: stop.pickup_time, drop_time: stop.drop_time } : null;
}

export function routeView(route: BusRoute, riderCount?: number) {
  return {
    id: route.id,
    name: route.name,
    description: route.description,
    active: route.active,
    service_status: route.service_status,
    status_note: route.status_note,
    status_updated_at: route.status_updated_at,
    status_minutes: route.status_minutes ?? null,
    driver_link_at: route.driver_link?.created_at ?? null,
    stops: route.stops.map((s) => ({ ...stopView(s)!, ...(s.location ? { location: s.location } : {}) })),
    ...(riderCount === undefined ? {} : { rider_count: riderCount }),
    created_at: route.created_at,
    updated_at: route.updated_at,
  };
}

function enrolmentView(row: BusEnrolment, route: BusRoute | null) {
  return {
    status: row.status,
    started_on: row.started_on,
    ended_on: row.ended_on,
    route: route
      ? {
          id: route.id,
          name: route.name,
          service_status: route.service_status,
          status_note: route.status_note,
          status_updated_at: route.status_updated_at,
          status_minutes: route.status_minutes ?? null,
        }
      : null,
    stop: stopView(route?.stops.find((s) => s.id === row.stop_id)),
  };
}

function requestView(row: BusRequest, routes: Map<string, BusRoute>) {
  const route = row.route_id ? routes.get(row.route_id) : undefined;
  const stop = route?.stops.find((s) => s.id === row.stop_id);
  return {
    id: row.id,
    student_id: row.student_id,
    type: row.type,
    status: row.status,
    route: route ? { id: route.id, name: route.name } : null,
    stop: stopView(stop),
    offer: row.offer ? { ...row.offer, key: stop ? offerKey(stop) : null } : null,
    place_text: row.place_text,
    note: row.note,
    requested_by_count: row.requested_by_linked_contact_ids.length,
    created_at: row.created_at,
    decided_at: row.decided_at,
    decision_note: row.decision_note,
  };
}

async function routeMap(kv: KVNamespace): Promise<Map<string, BusRoute>> {
  return new Map((await listRoutes(kv)).map((r) => [r.id, r]));
}

export async function studentLabel(kv: KVNamespace, studentId: string) {
  const student = await getStudent(kv, studentId);
  if (!student) return { id: studentId, name: '', admission_no: '', class_name: '', division_name: '' };
  const [klass, division] = await Promise.all([getClass(kv, student.class_id), getDivision(kv, student.division_id)]);
  return {
    id: student.id,
    name: student.name,
    admission_no: student.admission_no,
    class_name: klass?.name ?? '',
    division_name: division?.name ?? '',
  };
}

export async function adminRoutesView(kv: KVNamespace) {
  const [routes, riders] = await Promise.all([listRoutes(kv), listActiveEnrolments(kv)]);
  return routes.map((r) => routeView(r, riders.filter((e) => e.route_id === r.id).length));
}

export async function adminRosterView(kv: KVNamespace, routeId: string | null) {
  const [routes, riders] = await Promise.all([routeMap(kv), listActiveEnrolments(kv)]);
  const rows = await Promise.all(
    riders
      .filter((e) => !routeId || e.route_id === routeId)
      .map(async (e) => ({
        student: await studentLabel(kv, e.student_id),
        ...enrolmentView(e, routes.get(e.route_id) ?? null),
      })),
  );
  return rows.sort((a, b) => a.student.name.localeCompare(b.student.name));
}

export async function adminRequestsView(kv: KVNamespace, status: 'open' | 'all') {
  const [routes, rows] = await Promise.all([routeMap(kv), listRequests(kv, status)]);
  return Promise.all(
    rows.map(async (row) => {
      const [current, place] = await Promise.all([
        activeEnrolment(kv, row.student_id),
        row.status === 'open' ? getJson<StopLocation>(kv, P.requestPlace(row.id)) : null,
      ]);
      return {
        ...requestView(row, routes),
        ...(place ? { place } : {}),
        student: await studentLabel(kv, row.student_id),
        current: current ? enrolmentView(current, routes.get(current.route_id) ?? null) : null,
      };
    }),
  );
}

export async function adminStudentBusView(kv: KVNamespace, studentId: string) {
  const [routes, current, requests] = await Promise.all([
    routeMap(kv),
    getEnrolment(kv, studentId),
    studentRequests(kv, studentId),
  ]);
  return {
    enrolment: current ? enrolmentView(current, routes.get(current.route_id) ?? null) : null,
    requests: requests.map((r) => requestView(r, routes)),
  };
}

/** F60 — where a family's map opens: the area the buses drive, about a kilometre rough, no stop. */
function busArea(routes: Map<string, BusRoute>): StopLocation | null {
  const places = [...routes.values()].flatMap((r) => r.stops.flatMap((s) => s.location ?? []));
  if (places.length === 0) return null;
  const middle = (of: (p: StopLocation) => number) =>
    Math.round((places.reduce((sum, p) => sum + of(p), 0) / places.length) * 100) / 100;
  return { lat: middle((p) => p.lat), lng: middle((p) => p.lng) };
}

/**
 * Parent view. AC 1/5: route and stop data only for a child who is on the bus. A child who is
 * not gets `enrolled: false` and their own request history, nothing else.
 */
export async function parentBusView(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null,
): Promise<{ ok: true; data: object } | ParentFail> {
  const access = await parentStudent(kv, userId, activeStudentId);
  if (!access.ok) return access;
  const studentId = access.studentId;
  const [routes, current, requests, fleet] = await Promise.all([
    routeMap(kv),
    activeEnrolment(kv, studentId),
    studentRequests(kv, studentId),
    getFleet(kv),
  ]);
  const withPlace = await Promise.all(
    requests.map(async (r) => r.status === 'open' && (await kv.get(P.requestPlace(r.id), { type: 'text' })) !== null),
  );
  return {
    ok: true,
    data: {
      student_id: studentId,
      map_start: busArea(routes),
      enrolled: Boolean(current),
      enrolment: current
        ? { ...enrolmentView(current, routes.get(current.route_id) ?? null), ...routeForFamilies(fleet, current.route_id) }
        : null,
      // AC 8: past requests stay visible, read-only; only open ones can still change.
      requests: requests.map((r, i) => ({ ...requestView(r, routes), has_place: withPlace[i]! })),
    },
  };
}

/** Routes and stops a bus child's family can pick from. 404 for anyone else (AC 5). */
export async function parentRouteOptions(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null,
): Promise<{ ok: true; data: unknown } | ParentFail> {
  const access = await parentStudent(kv, userId, activeStudentId);
  if (!access.ok) return access;
  const current = await activeEnrolment(kv, access.studentId);
  if (!current) return { ok: false, code: 'NOT_ENROLLED' };
  const routes = (await listRoutes(kv)).filter((r) => r.active);
  return {
    ok: true,
    data: routes.map((r) => ({
      id: r.id,
      name: r.name,
      is_current: r.id === current.route_id,
      stops: r.stops.map((s) => ({ ...stopView(s)!, is_current: s.id === current.stop_id })),
    })),
  };
}

export async function countStudentBusRecords(kv: KVNamespace, studentId: string): Promise<number> {
  const [places, rides] = await Promise.all([countPlaces(kv, studentId), countStudentRides(kv, studentId)]);
  return places + rides;
}

async function countPlaces(kv: KVNamespace, studentId: string): Promise<number> {
  const [enrolment, past, requests] = await Promise.all([
    getEnrolment(kv, studentId),
    getJson<BusEnrolment[]>(kv, P.pastEnrolments(studentId)),
    getJson<string[]>(kv, P.studentRequestIds(studentId)),
  ]);
  return (enrolment ? 1 : 0) + (past?.length ?? 0) + (requests?.length ?? 0);
}

/** F31 — deletes a child's bus places and requests, which can tell where the family lives. */
export async function eraseStudentBus(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  return withStudentLock(studentId, async () => {
    if (!budget.take(12)) return { deleted: 0, complete: false };
    const places = await countPlaces(kv, studentId);
    const ids = (await getJson<string[]>(kv, P.studentRequestIds(studentId))) ?? [];
    // Before the requests, whose ids lead to them.
    const places_gone = await deleteRecords(kv, ids, P.requestPlace, budget);
    if (!places_gone.complete) return { deleted: 0, complete: false };
    const { done, complete } = await deleteRecords(kv, ids, P.request, budget);
    if (done.length > 0) await dropFromIndex(kv, P.allRequestIds, done);
    if (!complete) {
      await dropFromIndex(kv, P.studentRequestIds(studentId), done);
      return { deleted: done.length, complete: false };
    }
    await dropFromIndex(kv, P.activeStudentIds, [studentId]);
    await kv.delete(P.studentRequestIds(studentId));
    await kv.delete(P.pastEnrolments(studentId));
    await kv.delete(P.enrolment(studentId));
    return { deleted: places, complete: true };
  });
}
