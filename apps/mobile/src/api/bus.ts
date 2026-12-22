import { apiFetch } from './http';

export type BusServiceStatus = 'normal' | 'delayed' | 'not_running';
export type BusRequestType = 'join' | 'change_stop' | 'change_route' | 'new_stop' | 'leave';
export type BusRequestStatus = 'open' | 'approved' | 'rejected' | 'superseded';

export type BusStop = { id: string; name: string; pickup_time: string | null; drop_time: string | null };

export type ParentBusEnrolment = {
  status: 'active';
  started_on: string;
  route: {
    id: string;
    name: string;
    service_status: BusServiceStatus;
    status_note: string | null;
    status_updated_at: string | null;
  } | null;
  stop: BusStop | null;
};

export type ParentBusRequest = {
  id: string;
  type: BusRequestType;
  status: BusRequestStatus;
  route: { id: string; name: string } | null;
  stop: BusStop | null;
  place_text: string | null;
  note: string | null;
  created_at: string;
  decided_at: string | null;
  decision_note: string | null;
};

/** F15 — a child not on the bus gets `enrolled: false` and no route data (AC 1). */
export type ParentBusView = {
  student_id: string;
  enrolled: boolean;
  enrolment: ParentBusEnrolment | null;
  requests: ParentBusRequest[];
};

export type BusRouteOption = {
  id: string;
  name: string;
  is_current: boolean;
  stops: Array<BusStop & { is_current: boolean }>;
};

export type NewBusRequest = {
  type: BusRequestType;
  route_id?: string;
  stop_id?: string;
  place_text?: string;
  note?: string;
};

export function getParentBusMobile(token: string) {
  return apiFetch('/v1/linked-contact/bus', { method: 'GET' }, token);
}

/** Only for a child on the bus; 404 otherwise (AC 5). */
export function listBusRouteOptionsMobile(token: string) {
  return apiFetch('/v1/linked-contact/bus/routes', { method: 'GET' }, token);
}

export function createBusRequestMobile(token: string, body: NewBusRequest) {
  return apiFetch('/v1/linked-contact/bus/requests', { method: 'POST', body: JSON.stringify(body) }, token);
}
