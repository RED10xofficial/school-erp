import type { ApiError } from './auth-api';
import type { MapConfig } from './bus-trip-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, { credentials: 'include', ...init });
  const text = res.status === 204 ? '' : await res.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = {};
    }
  }
  const body = parsed as T & ApiError;
  if (!res.ok) return { ok: false, status: res.status, body };
  return { ok: true, body };
}

function send<T>(method: string, path: string, body?: unknown) {
  return request<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export const SERVICE_STATUSES = ['normal', 'delayed', 'breakdown', 'route_changed', 'not_running'] as const;
export type BusServiceStatus = (typeof SERVICE_STATUSES)[number];
export type StopLocation = { lat: number; lng: number };
export type BusRequestType = 'join' | 'change_stop' | 'change_route' | 'new_stop' | 'leave';
export type BusRequestStatus = 'open' | 'offered' | 'approved' | 'rejected' | 'declined' | 'expired' | 'superseded';
export const FEE_PERIODS = ['month', 'term', 'year'] as const;
export type BusOffer = { fee: { amount: number; per: (typeof FEE_PERIODS)[number] } | null; answer_by: string };

export type BusStop = {
  id: string;
  name: string;
  pickup_time: string | null;
  drop_time: string | null;
  location?: StopLocation;
};
type StopInput = {
  name: string;
  pickup_time: string | null;
  drop_time: string | null;
  location: StopLocation | null;
};

export type BusRoute = {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  service_status: BusServiceStatus;
  status_note: string | null;
  status_updated_at: string | null;
  driver_link_at: string | null;
  stops: BusStop[];
  rider_count?: number;
};

export type BusStudent = {
  id: string;
  name: string;
  admission_no: string;
  class_name: string;
  division_name: string;
};

export type BusEnrolment = {
  status: 'active' | 'ended';
  started_on: string;
  ended_on: string | null;
  route: { id: string; name: string; service_status: BusServiceStatus; status_note: string | null } | null;
  stop: BusStop | null;
};

export type BusRosterRow = BusEnrolment & { student: BusStudent };

export type BusRequest = {
  id: string;
  student_id: string;
  type: BusRequestType;
  status: BusRequestStatus;
  route: { id: string; name: string } | null;
  stop: BusStop | null;
  offer: BusOffer | null;
  place_text: string | null;
  note: string | null;
  requested_by_count: number;
  created_at: string;
  decided_at: string | null;
  decision_note: string | null;
};

/** `place` is rough, and only there while the request waits for the office (F60). */
export type AdminBusRequest = BusRequest & { student: BusStudent; current: BusEnrolment | null; place?: StopLocation };

export type StudentBus = { enrolment: BusEnrolment | null; requests: BusRequest[] };

export const busApi = {
  routes: () => request<{ data: BusRoute[]; map: MapConfig }>('/v1/admin/bus/routes'),
  createRoute: (body: { name: string; description?: string | null }) =>
    send<BusRoute>('POST', '/v1/admin/bus/routes', body),
  updateRoute: (
    routeId: string,
    body: Partial<{
      name: string;
      description: string | null;
      active: boolean;
      service_status: BusServiceStatus;
      status_note: string | null;
    }>,
  ) => send<BusRoute>('PATCH', `/v1/admin/bus/routes/${encodeURIComponent(routeId)}`, body),
  addStop: (routeId: string, body: StopInput) =>
    send<BusRoute>('POST', `/v1/admin/bus/routes/${encodeURIComponent(routeId)}/stops`, body),
  updateStop: (
    routeId: string,
    stopId: string,
    body: Partial<StopInput & { move: 'up' | 'down' }>,
  ) =>
    send<BusRoute>(
      'PATCH',
      `/v1/admin/bus/routes/${encodeURIComponent(routeId)}/stops/${encodeURIComponent(stopId)}`,
      body,
    ),
  removeStop: (routeId: string, stopId: string) =>
    send<BusRoute>(
      'DELETE',
      `/v1/admin/bus/routes/${encodeURIComponent(routeId)}/stops/${encodeURIComponent(stopId)}`,
    ),
  roster: () => request<{ data: BusRosterRow[] }>('/v1/admin/bus/roster'),
  student: (studentId: string) => request<StudentBus>(`/v1/admin/bus/students/${encodeURIComponent(studentId)}`),
  assign: (studentId: string, body: { route_id: string; stop_id: string }) =>
    send<StudentBus>('PUT', `/v1/admin/bus/students/${encodeURIComponent(studentId)}`, body),
  end: (studentId: string, reason: string | null) =>
    send<StudentBus>('POST', `/v1/admin/bus/students/${encodeURIComponent(studentId)}/end`, { reason }),
  requests: (status: 'open' | 'all') => request<{ data: AdminBusRequest[] }>(`/v1/admin/bus/requests?status=${status}`),
  decide: (
    requestId: string,
    body: {
      decision: 'approve' | 'offer' | 'reject';
      route_id?: string;
      stop_id?: string;
      note?: string | null;
      offer?: BusOffer;
    },
  ) =>
    send<{ id: string; status: BusRequestStatus; superseded: string[] }>(
      'POST',
      `/v1/admin/bus/requests/${encodeURIComponent(requestId)}/decision`,
      body,
    ),
};

export function serviceStatusTone(status: BusServiceStatus): 'success' | 'warning' | 'error' {
  if (status === 'normal') return 'success';
  return status === 'delayed' || status === 'route_changed' ? 'warning' : 'error';
}

export function requestStatusTone(status: BusRequestStatus): 'default' | 'success' | 'warning' | 'error' | 'muted' {
  if (status === 'approved') return 'success';
  if (status === 'offered') return 'warning';
  if (status === 'rejected' || status === 'declined') return 'error';
  return status === 'open' ? 'default' : 'muted';
}

export function classLabel(s: BusStudent): string {
  return [s.class_name, s.division_name].filter(Boolean).join(' ');
}
