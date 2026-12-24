import { request } from './request';

export type EmergencyContact = { name: string; relation: string; phone: string };

export type HealthProfile = {
  contacts: EmergencyContact[];
  allergies: string;
  conditions: string;
  instructions: string;
  updated_at: string | null;
};

type Child = { student_id: string; student_name: string; admission_no: string; class_label: string };

export type Dose = { id: string; date: string; time: string; note: string };

export type ChildMedicine = {
  id: string;
  name: string;
  dose: string;
  when: string;
  note: string;
  start: string;
  end: string;
  state: 'later' | 'now' | 'stopped' | 'over';
  doses: Dose[];
  guardian_name: string;
};

export type MedicineToday = Child &
  ChildMedicine & {
    given_today: Dose[];
    guardian_phone: string;
    /** False when the guardian who gave the permission has lost access to the child. */
    allowed: boolean;
    allergies: string;
  };

export const OUTCOMES = ['resting', 'class', 'home', 'doctor'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export type VisitInput = { time: string; problem: string; action: string; outcome: Outcome };
export type ChildVisit = VisitInput & { id: string; date: string };
export type SickRoomVisit = Child & ChildVisit & { today: boolean };
export type HealthAlert = Child & HealthProfile;

export type ChildHealth = { profile: HealthProfile; medicines: ChildMedicine[]; visits: ChildVisit[] };

const BASE = '/v1/admin/child-health';
const id = encodeURIComponent;

export const childHealthApi = {
  medicines: () => request<{ data: MedicineToday[] }>(`${BASE}/medicines`),
  /** `seen`: today's doses on screen, so that a dose recorded meanwhile by someone else is noticed. */
  addDose: (medicineId: string, body: { time: string; note: string; seen: number }) =>
    request<{ ok: true }>(`${BASE}/medicines/${id(medicineId)}/doses`, 'POST', body),
  removeDose: (medicineId: string, doseId: string) =>
    request<{ ok: true }>(`${BASE}/medicines/${id(medicineId)}/doses/${id(doseId)}`, 'DELETE'),
  visits: () => request<{ data: SickRoomVisit[] }>(`${BASE}/visits`),
  addVisit: (body: VisitInput & { student_id: string; date: string }) =>
    request<{ id: string }>(`${BASE}/visits`, 'POST', body),
  changeVisit: (visitId: string, body: VisitInput) => request<{ ok: true }>(`${BASE}/visits/${id(visitId)}`, 'PUT', body),
  removeVisit: (visitId: string) => request<{ ok: true }>(`${BASE}/visits/${id(visitId)}`, 'DELETE'),
  alerts: () => request<{ data: HealthAlert[] }>(`${BASE}/alerts`),
  child: (studentId: string) => request<ChildHealth>(`${BASE}/students/${id(studentId)}`),
};

const KNOWN_ERRORS = ['CHANGED', 'CLOSED', 'NOT_ALLOWED', 'NOT_FOUND', 'BAD_TIME'];

/** Key of the message for a refused save. */
export const saveError = (code?: string) => `admin.health.error.${code && KNOWN_ERRORS.includes(code) ? code : 'save'}`;
