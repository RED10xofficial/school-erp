import type { ApiError } from './auth-api';
import type { BusServiceStatus, StopLocation } from './bus-api';
import type { DriverLeaveStatus } from './bus-fleet-api';
import type { Tap } from './driver-queue';
import { request, type ApiResult } from './request';

export type MapConfig = { tiles: string; credit: string };
export type TripDirection = 'morning' | 'afternoon';

export type TripStop = {
  id: string;
  name: string;
  time: string | null;
  location: StopLocation | null;
  state: 'reached' | 'next' | 'ahead' | 'skipped';
};

export type BusTrip<Stop = TripStop> = {
  direction: TripDirection;
  running: boolean;
  started_at: string;
  ended_at: string | null;
  position: (StopLocation & { at: string }) | null;
  delay_minutes: number;
  stops: Stop[];
};

type RouteStatus = {
  id: string;
  name: string;
  service_status: BusServiceStatus;
  status_note: string | null;
  status_minutes: number | null;
};

type Boarding = { children: number; on: number; off: number; missed: number; not_listed: string[] };
export type LiveBus = RouteStatus & {
  driver_link_at: string | null;
  trip: (BusTrip & { boarding: Boarding | null }) | null;
};

/** F51 */
type BusStudentLabel = { id: string; name: string; class_name: string; division_name: string };
type Ride = { state: 'on' | 'off' | 'missed'; on_at: string | null; off_at: string | null; missed_at: string | null };
export type BoardingRow = {
  direction: TripDirection;
  student: BusStudentLabel;
  stop_name: string | null;
  expected: boolean;
  ride: Ride | null;
};

type MissedRef = { route_id: string; date: string; direction: TripDirection; student_id: string };
export type OfficeAlerts = {
  sos: { route_id: string; route_name: string; at: string; cancelled_at: string | null; position: StopLocation | null }[];
  missed: (MissedRef & { stop_name: string; at: string; route_name: string; student: BusStudentLabel })[];
  /** F60 */
  fleet: { papers: number; papers_expired: number; leaves: number };
};
export type HandledAlert = { kind: 'sos'; route_id: string; at: string } | ({ kind: 'missed' } & MissedRef);

export type DriverChild = {
  id: string;
  name: string;
  class_label: string;
  expected: boolean;
  state: Ride['state'] | null;
};
export type DriverStop = TripStop & { listed: boolean; children: DriverChild[] };
export type DriverBus = {
  route: RouteStatus;
  stop_count: number;
  office_phone: string | null;
  sos: { at: string; cancelled_at: string | null; handled_at: string | null } | null;
  trip: (BusTrip<DriverStop> & { on_bus: number; school_listed: boolean }) | null;
  /** F60 — whether this driver drives today. */
  access: 'drive' | 'relief_drives' | 'not_yet';
  relief: boolean;
  relief_days: { from: string; to: string } | null;
  /** Null for a relief driver. */
  leaves: { id: string; from: string; to: string; status: DriverLeaveStatus; note: string | null }[] | null;
};

/** In place of a stop: the children get on at school in the afternoon. */
export const SCHOOL = 'school';

export type DriverReport =
  | { kind: 'late'; minutes: number }
  | { kind: 'breakdown' }
  | { kind: 'route_changed'; skipped: string[] }
  | { kind: 'normal' };

const route = (id: string) => `/v1/admin/bus/routes/${encodeURIComponent(id)}`;

/** F44 — the office's view of the buses on the road. */
export const busLiveApi = {
  live: () => request<{ map: MapConfig; data: LiveBus[]; office_phone: string | null }>('/v1/admin/bus/live'),
  alerts: () => request<OfficeAlerts>('/v1/admin/bus/alerts'),
  handled: (alert: HandledAlert) => request<{ ok: true }>('/v1/admin/bus/alerts/handled', 'POST', alert),
  boarding: (routeId: string, date: string) =>
    request<{ data: BoardingRow[] }>(`/v1/admin/bus/boarding?${new URLSearchParams({ route_id: routeId, date }).toString()}`),
  saveOfficePhone: (phone: string) =>
    request<{ office_phone: string | null }>('/v1/admin/bus/office-phone', 'PUT', { phone }),
  createLink: (routeId: string) => request<{ key: string }>(`${route(routeId)}/driver-link`, 'POST'),
  removeLink: (routeId: string) => request<{ ok: true }>(`${route(routeId)}/driver-link`, 'DELETE'),
  endTrip: (routeId: string) => request<{ ok: true }>(`${route(routeId)}/end-trip`, 'POST'),
};

/** F44 — the driver has no account: the key from the private link opens one route. Never throws. */
export function driverApi(key: string) {
  const call = async (
    path: string,
    body?: unknown,
    { method = body === undefined ? 'GET' : 'POST', headers = {} }: { method?: string; headers?: Record<string, string> } = {},
  ): Promise<ApiResult<DriverBus>> => {
    try {
      const res = await fetch(`/v1/driver/bus${path}`, {
        method,
        // Not the office's login, even in a browser that has one.
        credentials: 'omit',
        headers: { 'X-Driver-Key': key, 'Content-Type': 'application/json', ...headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(20_000),
      });
      const parsed = (await res.json().catch(() => ({}))) as DriverBus & ApiError;
      return res.ok ? { ok: true, body: parsed } : { ok: false, status: res.status, body: parsed };
    } catch {
      return { ok: false, status: 0, body: { error: { code: 'NETWORK', message: '' } } };
    }
  };
  return {
    get: () => call(''),
    start: (direction: TripDirection) => call('/start', { direction }),
    position: (p: StopLocation & { accuracy: number }) => call('/position', p),
    /** F60 — with how long ago it was, so that a wrong clock on the phone does no harm. */
    tap: ({ path, body, at, trip }: Tap) =>
      call(`/${path}`, body, {
        headers: { 'X-Tapped-Ago': String(Math.max(0, Math.round((Date.now() - at) / 1000))), 'X-Trip': trip },
      }),
    askLeave: (from: string, to: string) => call('/leave', { from, to }),
    cancelLeave: (id: string) => call(`/leave/${encodeURIComponent(id)}`, undefined, { method: 'DELETE' }),
    sos: (position: StopLocation | null) => call('/sos', { position }),
    cancelSos: () => call('/sos/cancel', {}),
  };
}
