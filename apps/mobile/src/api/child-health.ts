import { apiFetch } from './http';

export type EmergencyContact = { name: string; relation: string; phone: string };

type Details = {
  /** In the order in which they should be called. */
  contacts: EmergencyContact[];
  allergies: string;
  conditions: string;
  instructions: string;
};

export type HealthProfile = Details & { updated_at: string | null };

export type MedicineInput = { name: string; dose: string; when: string; note: string; start: string; end: string };

export type ChildMedicine = MedicineInput & {
  id: string;
  state: 'later' | 'now' | 'stopped' | 'over';
  /** Newest first. */
  doses: { id: string; date: string; time: string; note: string }[];
  /** Only the guardian who gave the permission can stop it. */
  can_stop: boolean;
};

export type SickRoomVisit = {
  id: string;
  date: string;
  time: string;
  problem: string;
  action: string;
  outcome: 'resting' | 'class' | 'home' | 'doctor';
};

export type ChildHealth = {
  /** By the school's clock. */
  today: string;
  /** The last day on which a medicine can start. */
  last_start: string;
  max_days: number;
  profile: HealthProfile;
  medicines: ChildMedicine[];
  visits: SickRoomVisit[];
};

export type ClassHealthRow = Details & {
  student_id: string;
  student_name: string;
  /** There is an allergy, a condition or an instruction. */
  alert: boolean;
  /** Medicines for today. */
  medicines: { id: string; name: string; dose: string; when: string; given_today: string[] }[];
  /** Sick-room visits today. */
  visits: SickRoomVisit[];
};

const PARENT = '/v1/linked-contact/child-health';

export function getChildHealthMobile(token: string) {
  return apiFetch(PARENT, { method: 'GET' }, token);
}

/** `base` is the version that was on screen: another guardian's change is never overwritten unseen. */
export function saveHealthProfileMobile(token: string, input: Details & { base: string | null }) {
  return apiFetch(`${PARENT}/profile`, { method: 'PUT', body: JSON.stringify(input) }, token);
}

export function addMedicineMobile(token: string, input: MedicineInput) {
  return apiFetch(`${PARENT}/medicines`, { method: 'POST', body: JSON.stringify(input) }, token);
}

export function stopMedicineMobile(token: string, id: string) {
  return apiFetch(`${PARENT}/medicines/${encodeURIComponent(id)}/stop`, { method: 'POST' }, token);
}

/** Children of the teacher's own class whom the teacher should know about. */
export function getClassHealthMobile(token: string) {
  return apiFetch('/v1/teacher/child-health', { method: 'GET' }, token);
}
