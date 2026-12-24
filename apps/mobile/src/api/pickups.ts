import { apiFetch } from './http';

export type PickupStatus = 'pending' | 'approved' | 'declined' | 'cancelled' | 'collected';

export type ChildPickup = {
  id: string;
  date: string;
  time: string;
  status: PickupStatus;
  /** The day has passed, by the school's clock. */
  over: boolean;
  collected_at: string | null;
  /** False for another guardian's request: reason and note are empty then. */
  mine: boolean;
  reason: string;
  note: string;
  can_cancel: boolean;
};

export type ChildPickups = {
  /** The office lets this guardian collect the child. */
  allowed: boolean;
  today: string;
  /** The last day that can be asked for. */
  last_date: string;
  data: ChildPickup[];
};

export type PickupInput = { date: string; time: string; reason: string };

export type ClassPickup = {
  id: string;
  time: string;
  student_id: string;
  student_name: string;
  guardian_name: string;
  collected_at: string | null;
};

const PARENT = '/v1/linked-contact/pickups';

export function getChildPickupsMobile(token: string) {
  return apiFetch(PARENT, { method: 'GET' }, token);
}

export function requestPickupMobile(token: string, input: PickupInput) {
  return apiFetch(PARENT, { method: 'POST', body: JSON.stringify(input) }, token);
}

export function cancelPickupMobile(token: string, id: string) {
  return apiFetch(`${PARENT}/${encodeURIComponent(id)}`, { method: 'DELETE' }, token);
}

/** Children of the teacher's class who leave early today. */
export function getClassPickupsMobile(token: string) {
  return apiFetch('/v1/teacher/pickups', { method: 'GET' }, token);
}
