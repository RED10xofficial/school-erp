import type { ApiError } from './auth-api';
import type { BusServiceStatus, StopLocation } from './bus-api';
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

export type LiveBus = RouteStatus & { driver_link_at: string | null; trip: BusTrip | null };

export type DriverStop = TripStop & { children: number };
export type DriverBus = { route: RouteStatus; stop_count: number; trip: BusTrip<DriverStop> | null };

export type DriverReport =
  | { kind: 'late'; minutes: number }
  | { kind: 'breakdown' }
  | { kind: 'route_changed'; skipped: string[] }
  | { kind: 'normal' };

const route = (id: string) => `/v1/admin/bus/routes/${encodeURIComponent(id)}`;

/** F44 — the office's view of the buses on the road. */
export const busLiveApi = {
  live: () => request<{ map: MapConfig; data: LiveBus[] }>('/v1/admin/bus/live'),
  createLink: (routeId: string) => request<{ key: string }>(`${route(routeId)}/driver-link`, 'POST'),
  removeLink: (routeId: string) => request<{ ok: true }>(`${route(routeId)}/driver-link`, 'DELETE'),
  endTrip: (routeId: string) => request<{ ok: true }>(`${route(routeId)}/end-trip`, 'POST'),
};

/** F44 — the driver has no account: the key from the private link opens one route. Never throws. */
export function driverApi(key: string) {
  const call = async (path: string, body?: unknown): Promise<ApiResult<DriverBus>> => {
    try {
      const res = await fetch(`/v1/driver/bus${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        // Not the office's login, even in a browser that has one.
        credentials: 'omit',
        headers: { 'X-Driver-Key': key, 'Content-Type': 'application/json' },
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
    reached: (stopId: string) => call('/reached', { stop_id: stopId }),
    report: (report: DriverReport) => call('/report', report),
    end: () => call('/end', {}),
  };
}
