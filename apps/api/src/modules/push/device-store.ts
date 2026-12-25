/** F32 — the phones a parent or teacher (F45) gets alerts on, and which alerts they want. */
import { deleteWaiting } from './waiting';

export const ALERT_KINDS = ['attendance', 'bus', 'requests', 'health', 'events', 'chat', 'homework'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export type AlertPreferences = Record<AlertKind, boolean>;
export type PushLanguage = 'en' | 'ml';

export type PushDevice = {
  token: string;
  language: PushLanguage;
  /** Alerts stop with this login: sign-out, password reset, closed account or expiry. */
  session_id: string;
};

/** HH:MM */
export type Hours = { from: string; to: string };

type PushUser = {
  devices: PushDevice[];
  preferences: AlertPreferences;
  /** How many stops ahead the bus is when the parent is told (F44). */
  bus_stops: 2 | 3;
  /** A teacher's hours for chat alerts (F45). Null = only the school's quiet hours count. */
  office_hours: Hours | null;
};

const MAX_DEVICES = 5;
/** Same as a login. The app registers again each time it opens. */
const TOKEN_TTL_S = 60 * 60 * 24 * 14;

const userKey = (userId: string) => `push:user:${userId}`;
const tokenKey = (token: string) => `push:token:${token}`;

export async function getPushUser(kv: KVNamespace, userId: string): Promise<PushUser> {
  const raw = await kv.get(userKey(userId));
  const saved = raw ? (JSON.parse(raw) as Partial<PushUser>) : null;
  return {
    devices: saved?.devices ?? [],
    preferences: { attendance: true, bus: true, requests: true, health: true, events: true, chat: true, homework: true, ...saved?.preferences },
    bus_stops: saved?.bus_stops ?? 3,
    office_hours: saved?.office_hours ?? null,
  };
}

const putPushUser = (kv: KVNamespace, userId: string, user: PushUser) =>
  kv.put(userKey(userId), JSON.stringify(user));

export async function registerDevice(kv: KVNamespace, userId: string, device: PushDevice): Promise<void> {
  // A shared phone belongs to whoever signed in last, even if the other sign-out never reached us.
  const previous = await kv.get(tokenKey(device.token));
  if (previous && previous !== userId) {
    const other = await getPushUser(kv, previous);
    await putPushUser(kv, previous, { ...other, devices: other.devices.filter((d) => d.token !== device.token) });
  }
  const user = await getPushUser(kv, userId);
  const others = user.devices.filter((d) => d.token !== device.token && d.session_id !== device.session_id);
  await putPushUser(kv, userId, { ...user, devices: [device, ...others].slice(0, MAX_DEVICES) });
  await kv.put(tokenKey(device.token), userId, { expirationTtl: TOKEN_TTL_S });
}

export async function savePreferences(
  kv: KVNamespace,
  userId: string,
  patch: Partial<AlertPreferences>,
): Promise<AlertPreferences> {
  const user = await getPushUser(kv, userId);
  const preferences = { ...user.preferences, ...patch };
  await putPushUser(kv, userId, { ...user, preferences });
  return preferences;
}

export async function saveBusStops(kv: KVNamespace, userId: string, stops: 2 | 3): Promise<void> {
  await putPushUser(kv, userId, { ...(await getPushUser(kv, userId)), bus_stops: stops });
}

export async function saveOfficeHours(kv: KVNamespace, userId: string, hours: Hours | null): Promise<void> {
  await putPushUser(kv, userId, { ...(await getPushUser(kv, userId)), office_hours: hours });
}

/** F31 — part of erasing a guardian. */
export async function deletePushUser(kv: KVNamespace, userId: string): Promise<void> {
  const { devices } = await getPushUser(kv, userId);
  for (const { token } of devices) await kv.delete(tokenKey(token));
  await deleteWaiting(kv, userId);
  await kv.delete(userKey(userId));
}
