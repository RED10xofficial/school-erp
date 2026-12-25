/**
 * F51 — who got on and off the bus, and what the office must act on (KV).
 *
 * One key per child and trip, so a day and route is read with one prefix. KV deletes the records
 * itself: they tell when a child is where, so they are not kept longer than needed.
 */
import { schoolNow, todayIst } from '../fees/fees-store';
import type { ErasedPart, OpBudget } from '../retention/expire';
import type { StopLocation } from './bus-store';

export const RIDE_DAYS = 30;
const RIDE_TTL_S = RIDE_DAYS * 24 * 60 * 60;
const ALERT_TTL_S = 24 * 60 * 60;

export const DIRECTIONS = ['morning', 'afternoon'] as const;
export type TripDirection = (typeof DIRECTIONS)[number];

export type Ride = {
  /** `missed`: the driver was at the stop, or at school, and the child did not get on. */
  state: 'on' | 'off' | 'missed';
  on_at: string | null;
  off_at: string | null;
  missed_at: string | null;
};

const RIDES = 'bus:ride:';
const MISSED = 'bus:alert:missed:';
const SOS = 'bus:alert:sos:';
const OFFICE_PHONE = 'bus:office-phone';

export type RideRef = { date: string; route_id: string; direction: TripDirection; student_id: string };
const refKey = (r: RideRef) => `${r.date}:${r.route_id}:${r.direction}:${r.student_id}`;

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function names(kv: KVNamespace, prefix: string): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const page: KVNamespaceListResult<unknown> = await kv.list({ prefix, cursor });
    out.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

export const getRide = (kv: KVNamespace, ref: RideRef) => getJson<Ride>(kv, RIDES + refKey(ref));

/** Null takes a mark away again. A child who did not get on is put before the office. */
export async function saveRide(kv: KVNamespace, ref: RideRef, ride: Ride | null, stopName: string): Promise<void> {
  const key = refKey(ref);
  await Promise.all([
    ride
      ? kv.put(RIDES + key, JSON.stringify(ride), { expirationTtl: RIDE_TTL_S })
      : kv.delete(RIDES + key),
    ride?.state === 'missed'
      ? kv.put(MISSED + key, JSON.stringify({ ...ref, stop_name: stopName, at: ride.missed_at }), {
          expirationTtl: ALERT_TTL_S,
        })
      : kv.delete(MISSED + key),
  ]);
}

/** Everyone marked on one route on one day. */
export async function ridesOfDay(kv: KVNamespace, date: string, routeId: string) {
  const prefix = `${RIDES}${date}:${routeId}:`;
  const rows = await Promise.all(
    (await names(kv, prefix)).map(async (name) => {
      const [direction, student_id] = name.slice(prefix.length).split(':') as [TripDirection, string];
      const ride = await getJson<Ride>(kv, name);
      return ride ? [{ direction, student_id, ride }] : [];
    }),
  );
  return rows.flat();
}

/** Both trips of today, for the child's family. */
export async function ridesToday(kv: KVNamespace, routeId: string, studentId: string) {
  const [morning, afternoon] = await Promise.all(
    DIRECTIONS.map((direction) => getRide(kv, { date: todayIst(), route_id: routeId, direction, student_id: studentId })),
  );
  return { morning: morning ?? null, afternoon: afternoon ?? null };
}

// --- SOS ---

export type Sos = {
  route_id: string;
  at: string;
  position: StopLocation | null;
  /** The driver said it was a mistake. The office still has to look: it may not have been. */
  cancelled_at: string | null;
  handled_at: string | null;
};

const saveSos = (kv: KVNamespace, sos: Sos) =>
  kv.put(SOS + sos.route_id, JSON.stringify(sos), { expirationTtl: ALERT_TTL_S });

export const getSos = (kv: KVNamespace, routeId: string) => getJson<Sos>(kv, SOS + routeId);

/** Sent again while still open (a retry, or a place found later) it stays the same call for help. */
export async function raiseSos(kv: KVNamespace, routeId: string, position: StopLocation | null) {
  const old = await getSos(kv, routeId);
  const open = old && !old.handled_at && !old.cancelled_at ? old : null;
  const sos: Sos = {
    route_id: routeId,
    at: open?.at ?? schoolNow().toISOString(),
    position: position ?? open?.position ?? null,
    cancelled_at: null,
    handled_at: null,
  };
  await saveSos(kv, sos);
  return { sos, isNew: !open };
}

export async function cancelSos(kv: KVNamespace, routeId: string): Promise<boolean> {
  const sos = await getSos(kv, routeId);
  if (!sos || sos.handled_at || sos.cancelled_at) return false;
  await saveSos(kv, { ...sos, cancelled_at: schoolNow().toISOString() });
  return true;
}

// --- What the office must act on ---

export type MissedChild = RideRef & { stop_name: string; at: string };

export async function openBusAlerts(kv: KVNamespace): Promise<{ sos: Sos[]; missed: MissedChild[] }> {
  const all = await names(kv, 'bus:alert:');
  const read = async <T>(prefix: string) =>
    (await Promise.all(all.filter((n) => n.startsWith(prefix)).map((n) => getJson<T>(kv, n)))).flatMap((r) => r ?? []);
  const [sos, missed] = await Promise.all([read<Sos>(SOS), read<MissedChild>(MISSED)]);
  return { sos: sos.filter((s) => !s.handled_at), missed: missed.sort((a, b) => a.at.localeCompare(b.at)) };
}

/** `at` is the call the office saw, so a newer one is never closed unseen. */
export async function handleSos(kv: KVNamespace, routeId: string, at: string): Promise<boolean> {
  const sos = await getSos(kv, routeId);
  if (!sos || sos.at !== at) return false;
  if (!sos.handled_at) await saveSos(kv, { ...sos, handled_at: schoolNow().toISOString() });
  return true;
}

export const handleMissed = (kv: KVNamespace, ref: RideRef) => kv.delete(MISSED + refKey(ref));

export const getOfficePhone = (kv: KVNamespace) => kv.get(OFFICE_PHONE);
export const saveOfficePhone = (kv: KVNamespace, phone: string) =>
  phone ? kv.put(OFFICE_PHONE, phone) : kv.delete(OFFICE_PHONE);

// --- Erasure (F31) ---

export const countStudentRides = async (kv: KVNamespace, studentId: string) =>
  (await names(kv, RIDES)).filter((name) => name.endsWith(`:${studentId}`)).length;

export async function eraseStudentRides(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  let deleted = 0;
  for (const prefix of [MISSED, RIDES]) {
    let cursor: string | undefined;
    do {
      if (!budget.take(1)) return { deleted, complete: false };
      const page: KVNamespaceListResult<unknown> = await kv.list({ prefix, cursor });
      for (const { name } of page.keys.filter((k) => k.name.endsWith(`:${studentId}`))) {
        if (!budget.take(1)) return { deleted, complete: false };
        await kv.delete(name);
        if (prefix === RIDES) deleted += 1;
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  }
  return { deleted, complete: true };
}
