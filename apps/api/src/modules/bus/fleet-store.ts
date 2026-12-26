/**
 * F60 — the school's buses, their papers, who drives them, relief drivers and drivers' leave (KV).
 *
 * One small record for the whole school, only for the office. About a driver it keeps what is needed
 * to call them and to know that they may drive: no licence number, no ID card, no reason for leave.
 * A driver who stops is deleted at once; past leave and relief days go after 90 days.
 */
import { z } from 'zod';

import { addDays } from '../../lib/dated-keys';
import { withKeyLock } from '../../lib/key-lock';
import { todayIst } from '../fees/fees-store';

export const PAPERS = ['fitness', 'insurance', 'permit', 'pollution', 'tax'] as const;
/** Steps of the Motor Vehicles Department's Vidya Vahan tracking, ticked by the office. */
export const VIDYA_STEPS = ['device', 'account', 'parents', 'tested'] as const;

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v));
const text = (max: number) =>
  z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1).max(max));
const routeId = z.string().max(60).nullable();

export const vehicleBody = z.object({
  number: text(20).transform((v) => v.toUpperCase()),
  route_id: routeId,
  papers: z.object({
    fitness: date.nullable(),
    insurance: date.nullable(),
    permit: date.nullable(),
    pollution: date.nullable(),
    tax: date.nullable(),
  }),
  vidya: z.array(z.enum(VIDYA_STEPS)).max(VIDYA_STEPS.length),
});
export const driverBody = z.object({
  name: text(80),
  phone: z.string().trim().regex(/^\+?[0-9][0-9 -]{4,18}[0-9]$/),
  licence_until: date.nullable(),
  route_id: routeId,
});
export const daysBody = z.object({ from: date, to: date });
export const coverBody = daysBody.extend({ route_id: z.string().max(60), driver_id: z.string().max(60) });
export const leaveAnswerBody = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(200).nullable().default(null),
});

export type Vehicle = z.infer<typeof vehicleBody> & { id: string };
export type Driver = z.infer<typeof driverBody> & { id: string };
/** Another driver on a route, from the first to the last day. `hash` is of the key in their own link. */
export type Cover = z.infer<typeof coverBody> & { id: string; hash: string };
export type DriverLeave = z.infer<typeof daysBody> & {
  id: string;
  route_id: string;
  /** Null when the office has not written down who drives this route. */
  driver_id: string | null;
  status: 'open' | 'approved' | 'rejected';
  asked_at: string;
  /** From the office to the driver. The driver is never asked for a reason. */
  note: string | null;
};
export type Fleet = { vehicles: Vehicle[]; drivers: Driver[]; covers: Cover[]; leaves: DriverLeave[] };

const KEY = 'bus:fleet';
/** The office sees a paper this many days before it runs out. */
export const REMIND_DAYS = 30;
const KEEP_DAYS = 90;
export const MAX_DAYS = 60;
const MAX_OPEN_LEAVES = 5;

export type FleetError =
  | 'NOT_FOUND'
  | 'SAME_NUMBER'
  | 'ROUTE_TAKEN'
  | 'BAD_DAYS'
  | 'OWN_ROUTE'
  | 'COVERED'
  | 'DRIVER_BUSY'
  | 'LICENCE'
  | 'TOO_MANY';
type Result<T> = { ok: true; value: T } | { ok: false; code: FleetError };
const no = (code: FleetError) => ({ ok: false as const, code });
const yes = <T>(value: T) => ({ ok: true as const, value });

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

/** Typed, so that it skips the cache of the request. */
export async function getFleet(kv: KVNamespace): Promise<Fleet> {
  const raw = await kv.get(KEY, { type: 'text' });
  return { vehicles: [], drivers: [], covers: [], leaves: [], ...(raw ? (JSON.parse(raw) as Partial<Fleet>) : {}) };
}

function withoutOld(fleet: Fleet): Fleet {
  const oldest = addDays(todayIst(), -KEEP_DAYS);
  const recent = (row: { to: string }) => row.to >= oldest;
  return { ...fleet, covers: fleet.covers.filter(recent), leaves: fleet.leaves.filter(recent) };
}

function change<T>(kv: KVNamespace, edit: (fleet: Fleet) => Result<T>): Promise<Result<T>> {
  return withKeyLock(KEY, async () => {
    const fleet = withoutOld(await getFleet(kv));
    const result = edit(fleet);
    if (result.ok) await kv.put(KEY, JSON.stringify(fleet));
    return result;
  });
}

/** For the nightly job: old relief days and leave go even when nobody changes anything. */
export async function tidyFleet(kv: KVNamespace): Promise<void> {
  const fleet = await getFleet(kv);
  const kept = withoutOld(fleet);
  if (kept.covers.length < fleet.covers.length || kept.leaves.length < fleet.leaves.length) {
    await change(kv, () => yes(null));
  }
}

const overlaps = (a: { from: string; to: string }, b: { from: string; to: string }) => a.from <= b.to && b.from <= a.to;
const isPeriod = ({ from, to }: { from: string; to: string }) =>
  from >= todayIst() && to >= from && to <= addDays(from, MAX_DAYS - 1);

/** With an id it changes that one. */
export const saveVehicle = (kv: KVNamespace, id: string | null, input: z.infer<typeof vehicleBody>) =>
  change<Vehicle>(kv, (fleet) => {
    const others = fleet.vehicles.filter((v) => v.id !== id);
    if (id && others.length === fleet.vehicles.length) return no('NOT_FOUND');
    const plain = (number: string) => number.replace(/[^A-Z0-9]/g, '');
    if (others.some((v) => plain(v.number) === plain(input.number))) return no('SAME_NUMBER');
    if (input.route_id && others.some((v) => v.route_id === input.route_id)) return no('ROUTE_TAKEN');
    const vehicle = { ...input, id: id ?? newId('busv') };
    fleet.vehicles = [...others, vehicle].sort((a, b) => a.number.localeCompare(b.number));
    return yes(vehicle);
  });

export const removeVehicle = (kv: KVNamespace, id: string) =>
  change<null>(kv, (fleet) => {
    const left = fleet.vehicles.filter((v) => v.id !== id);
    if (left.length === fleet.vehicles.length) return no('NOT_FOUND');
    fleet.vehicles = left;
    return yes(null);
  });

/** `left_route` is the route the driver no longer drives: its link is still on their phone. */
export const saveDriver = (kv: KVNamespace, id: string | null, input: z.infer<typeof driverBody>) =>
  change<{ driver: Driver; left_route: string | null }>(kv, (fleet) => {
    const before = fleet.drivers.find((d) => d.id === id);
    if (id && !before) return no('NOT_FOUND');
    const others = fleet.drivers.filter((d) => d.id !== id);
    if (input.route_id && others.some((d) => d.route_id === input.route_id)) return no('ROUTE_TAKEN');
    const driver = { ...input, id: id ?? newId('busd') };
    fleet.drivers = [...others, driver].sort((a, b) => a.name.localeCompare(b.name));
    const old = before?.route_id ?? null;
    return yes({ driver, left_route: old !== input.route_id ? old : null });
  });

/** Everything about the driver goes. The caller also ends the links that are on their phone. */
export const removeDriver = (kv: KVNamespace, id: string) =>
  change<{ left_route: string | null; hashes: string[] }>(kv, (fleet) => {
    const driver = fleet.drivers.find((d) => d.id === id);
    if (!driver) return no('NOT_FOUND');
    const hashes = fleet.covers.filter((c) => c.driver_id === id).map((c) => c.hash);
    fleet.drivers = fleet.drivers.filter((d) => d.id !== id);
    fleet.covers = fleet.covers.filter((c) => c.driver_id !== id);
    fleet.leaves = fleet.leaves.filter((l) => l.driver_id !== id);
    return yes({ left_route: driver.route_id, hashes });
  });

export const addCover = (kv: KVNamespace, input: z.infer<typeof coverBody>, hash: string) =>
  change<Cover>(kv, (fleet) => {
    const driver = fleet.drivers.find((d) => d.id === input.driver_id);
    if (!driver) return no('NOT_FOUND');
    if (!isPeriod(input)) return no('BAD_DAYS');
    if (driver.route_id === input.route_id) return no('OWN_ROUTE');
    if (driver.licence_until && driver.licence_until < input.to) return no('LICENCE');
    const meets = fleet.covers.filter((c) => overlaps(c, input));
    if (meets.some((c) => c.route_id === input.route_id)) return no('COVERED');
    const away = fleet.leaves.some((l) => l.driver_id === driver.id && l.status === 'approved' && overlaps(l, input));
    if (away || meets.some((c) => c.driver_id === driver.id)) return no('DRIVER_BUSY');
    const cover = { ...input, id: newId('busc'), hash };
    fleet.covers.push(cover);
    return yes(cover);
  });

export const removeCover = (kv: KVNamespace, id: string) =>
  change<Cover>(kv, (fleet) => {
    const cover = fleet.covers.find((c) => c.id === id);
    if (!cover) return no('NOT_FOUND');
    fleet.covers = fleet.covers.filter((c) => c.id !== id);
    return yes(cover);
  });

export const coverOn = (fleet: Fleet, route: string, day: string) =>
  fleet.covers.find((c) => c.route_id === route && c.from <= day && day <= c.to) ?? null;

/** From the driver's page. Asking for the same days again changes nothing. */
export const askLeave = (kv: KVNamespace, route: string, days: z.infer<typeof daysBody>) =>
  change<{ leave: DriverLeave; is_new: boolean }>(kv, (fleet) => {
    if (!isPeriod(days)) return no('BAD_DAYS');
    const mine = fleet.leaves.filter((l) => l.route_id === route && l.status !== 'rejected');
    const same = mine.find((l) => l.from === days.from && l.to === days.to);
    if (same) return yes({ leave: same, is_new: false });
    if (mine.filter((l) => l.status === 'open').length >= MAX_OPEN_LEAVES) return no('TOO_MANY');
    const leave: DriverLeave = {
      id: newId('busl'),
      route_id: route,
      driver_id: fleet.drivers.find((d) => d.route_id === route)?.id ?? null,
      from: days.from,
      to: days.to,
      status: 'open',
      asked_at: new Date().toISOString(),
      note: null,
    };
    fleet.leaves.push(leave);
    return yes({ leave, is_new: true });
  });

/** The driver takes back a request that nobody has answered yet. */
export const cancelLeave = (kv: KVNamespace, route: string, id: string) =>
  change<null>(kv, (fleet) => {
    const leave = fleet.leaves.find((l) => l.id === id && l.route_id === route && l.status === 'open');
    if (!leave) return no('NOT_FOUND');
    fleet.leaves = fleet.leaves.filter((l) => l !== leave);
    return yes(null);
  });

export const answerLeave = (kv: KVNamespace, id: string, answer: z.infer<typeof leaveAnswerBody>) =>
  change<DriverLeave>(kv, (fleet) => {
    const leave = fleet.leaves.find((l) => l.id === id);
    if (!leave) return no('NOT_FOUND');
    leave.status = answer.decision === 'approve' ? 'approved' : 'rejected';
    leave.note = answer.note || null;
    return yes(leave);
  });

/** What the driver of a route sees of their own leave, until it is over. */
export const leavesOfRoute = (fleet: Fleet, route: string) => {
  const driver = fleet.drivers.find((d) => d.route_id === route)?.id ?? null;
  return fleet.leaves
    .filter((l) => l.route_id === route && l.driver_id === driver && l.to >= todayIst())
    .sort((a, b) => a.from.localeCompare(b.from))
    .map(({ id, from, to, status, note }) => ({ id, from, to, status, note }));
};

export type PaperDue = { of: 'vehicle' | 'driver'; id: string; name: string; paper: string; until: string; days: number };

/** Papers that ran out or will within 30 days, the most urgent first. */
export function papersDue(fleet: Fleet, today = todayIst()): PaperDue[] {
  const limit = addDays(today, REMIND_DAYS);
  const days = (until: string) => Math.round((Date.parse(until) - Date.parse(today)) / 86_400_000);
  const rows = [
    ...fleet.vehicles.flatMap((v) =>
      PAPERS.map((paper) => ({ of: 'vehicle' as const, id: v.id, name: v.number, paper: paper as string, until: v.papers[paper] })),
    ),
    ...fleet.drivers.map((d) => ({ of: 'driver' as const, id: d.id, name: d.name, paper: 'licence', until: d.licence_until })),
  ];
  return rows
    .flatMap((r) => (r.until && r.until <= limit ? [{ ...r, until: r.until, days: days(r.until) }] : []))
    .sort((a, b) => a.until.localeCompare(b.until));
}

/** For every office page: how many papers and leave requests wait. */
export async function fleetAlerts(kv: KVNamespace) {
  const fleet = await getFleet(kv);
  const today = todayIst();
  const due = papersDue(fleet, today);
  return {
    papers: due.length,
    papers_expired: due.filter((d) => d.days < 0).length,
    leaves: fleet.leaves.filter((l) => l.status === 'open' && l.to >= today).length,
  };
}

/** The office page. The hash of a link stays here. */
export function fleetView(fleet: Fleet) {
  const today = todayIst();
  const coming = <T extends { from: string; to: string }>(rows: T[]) =>
    rows.filter((r) => r.to >= today).sort((a, b) => a.from.localeCompare(b.from));
  return {
    vehicles: fleet.vehicles,
    drivers: fleet.drivers,
    covers: coming(fleet.covers).map(({ id, route_id, driver_id, from, to }) => ({ id, route_id, driver_id, from, to })),
    leaves: coming(fleet.leaves),
    due: papersDue(fleet, today),
  };
}

/** For the families of a route: the number on the bus, and who drives instead. First name only. */
export function routeForFamilies(fleet: Fleet, route: string) {
  const today = todayIst();
  const cover = fleet.covers
    .filter((c) => c.route_id === route && c.to >= today)
    .sort((a, b) => a.from.localeCompare(b.from))[0];
  const name = cover && fleet.drivers.find((d) => d.id === cover.driver_id)?.name.split(' ')[0];
  return {
    vehicle_number: fleet.vehicles.find((v) => v.route_id === route)?.number ?? null,
    relief: cover ? { from: cover.from, to: cover.to, driver: name ?? '' } : null,
  };
}
