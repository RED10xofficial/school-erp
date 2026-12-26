/**
 * F44, F60 — the private links that open the driver's page without an account. A route has one for
 * its own driver; a relief driver gets another that works only on their days. Only hashes are kept.
 */
import { addDays } from '../../lib/dated-keys';
import { todayIst } from '../fees/fees-store';
import { getRoute, saveRoute, type BusRoute } from './bus-store';
import { addCover, coverOn, getFleet, removeCover, type Cover } from './fleet-store';

const driverKey = (hash: string) => `bus:driver-link:${hash}`;

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function newKey(): Promise<{ key: string; hash: string }> {
  const key = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { key, hash: await sha256(key) };
}

/** A new link for a route. The old one stops working; the key itself is not kept. */
export async function createDriverLink(kv: KVNamespace, routeId: string): Promise<string | null> {
  const route = await getRoute(kv, routeId);
  if (!route) return null;
  const { key, hash } = await newKey();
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

/** F60 — a relief driver with a link of their own. KV deletes it after the last day. */
export async function createCover(kv: KVNamespace, input: Parameters<typeof addCover>[1]) {
  const { key, hash } = await newKey();
  const result = await addCover(kv, input, hash);
  if (!result.ok) return result;
  const over = Date.parse(`${addDays(input.to, 1)}T00:00:00+05:30`) / 1000;
  await kv.put(driverKey(hash), input.route_id, { expiration: Math.ceil(over) + 60 });
  return { ok: true as const, value: { cover: result.value, key } };
}

export async function cancelCover(kv: KVNamespace, id: string) {
  const result = await removeCover(kv, id);
  if (result.ok) await dropLinks(kv, [result.value.hash]);
  return result;
}

export const dropLinks = (kv: KVNamespace, hashes: string[]) =>
  Promise.all(hashes.map((hash) => kv.delete(driverKey(hash))));

export type DriverAccess = {
  route: BusRoute;
  /** `relief_drives`: the route's own driver on days when another one drives. `not_yet`: before the first relief day. */
  access: 'drive' | 'relief_drives' | 'not_yet';
  relief: boolean;
  days: Pick<Cover, 'from' | 'to'> | null;
};

/** What a driver's key opens now. The records have the last word, so a replaced link is dead at once. */
export async function driverAccess(kv: KVNamespace, key: string | undefined): Promise<DriverAccess | null> {
  if (!key || !/^[0-9a-f]{48}$/.test(key)) return null;
  const hash = await sha256(key);
  const routeId = await kv.get(driverKey(hash));
  const route = routeId ? await getRoute(kv, routeId) : null;
  if (!route?.active) return null;
  const [fleet, today] = [await getFleet(kv), todayIst()];
  if (route.driver_link?.hash === hash) {
    const cover = coverOn(fleet, route.id, today);
    return { route, relief: false, access: cover ? 'relief_drives' : 'drive', days: cover && { from: cover.from, to: cover.to } };
  }
  const cover = fleet.covers.find((c) => c.hash === hash && c.route_id === route.id);
  if (!cover || cover.to < today) return null;
  return { route, relief: true, access: cover.from > today ? 'not_yet' : 'drive', days: { from: cover.from, to: cover.to } };
}
