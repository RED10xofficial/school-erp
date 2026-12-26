import { apiFetch } from './http';

export type BusServiceStatus = 'normal' | 'delayed' | 'breakdown' | 'route_changed' | 'not_running';
export type BusRequestType = 'join' | 'change_stop' | 'change_route' | 'new_stop' | 'leave';
export type BusRequestStatus = 'open' | 'offered' | 'approved' | 'rejected' | 'declined' | 'expired' | 'superseded';
/** F60 — what the school offers. `key` stands for the stop and times shown, and goes back with the answer. */
export type BusOffer = {
  fee: { amount: number; per: 'month' | 'term' | 'year' } | null;
  answer_by: string;
  key: string | null;
};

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
  /** F60 */
  vehicle_number: string | null;
  relief: { from: string; to: string; driver: string } | null;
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
  offer: BusOffer | null;
  /** The family put a rough place on the map, and the school has not answered yet. */
  has_place: boolean;
};

/** F15 — a child not on the bus gets `enrolled: false` and no route data (AC 1). */
export type ParentBusView = {
  student_id: string;
  enrolled: boolean;
  enrolment: ParentBusEnrolment | null;
  requests: ParentBusRequest[];
  map: MapConfig;
  /** Roughly where the buses drive; null when the school has put no stop on the map. */
  map_start: Place | null;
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
  place?: Place;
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

export function answerBusOfferMobile(token: string, requestId: string, answer: 'accept' | 'decline', key: string) {
  return apiFetch(
    `/v1/linked-contact/bus/requests/${encodeURIComponent(requestId)}/answer`,
    { method: 'POST', body: JSON.stringify({ answer, key }) },
    token,
  );
}

export function removeBusPlaceMobile(token: string, requestId: string) {
  return apiFetch(`/v1/linked-contact/bus/requests/${encodeURIComponent(requestId)}/place`, { method: 'DELETE' }, token);
}

// --- F44: the bus on the road ---

export type Place = { lat: number; lng: number };
export type MapConfig = { tiles: string; credit: string };
export type NearStops = 2 | 3;

export type LiveStop = {
  id: string;
  name: string;
  time: string | null;
  location: Place | null;
  state: 'reached' | 'next' | 'ahead' | 'skipped';
};

export type LiveTrip = {
  direction: 'morning' | 'afternoon';
  running: boolean;
  started_at: string;
  ended_at: string | null;
  position: (Place & { at: string }) | null;
  delay_minutes: number;
  stops: LiveStop[];
  child: { stop_id: string; stops_away: number | null; expected: string | null };
};

/** F51 — what the driver marked for the child on one trip. */
export type BusRide = {
  state: 'on' | 'off' | 'missed';
  on_at: string | null;
  off_at: string | null;
  missed_at: string | null;
};

export type LiveBusView = {
  map: MapConfig;
  near_stops: NearStops;
  rides: { morning: BusRide | null; afternoon: BusRide | null };
  route: NonNullable<ParentBusEnrolment['route']>;
  trip: LiveTrip | null;
};

export function getLiveBusMobile(token: string) {
  return apiFetch('/v1/linked-contact/bus/live', { method: 'GET' }, token);
}

export function saveNearStopsMobile(token: string, stops: NearStops) {
  return apiFetch('/v1/linked-contact/bus/near', { method: 'PUT', body: JSON.stringify({ stops }) }, token);
}
