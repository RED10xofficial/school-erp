import type { FileRef } from './files-api';
import { request } from './request';

export type PickupStatus = 'pending' | 'approved' | 'declined' | 'cancelled' | 'collected';

export type Pickup = {
  id: string;
  date: string;
  time: string;
  reason: string;
  status: PickupStatus;
  /** What the office wrote to the guardian. */
  note: string;
  collected_at: string | null;
  /** The day has passed. */
  over: boolean;
  today: boolean;
  student_id: string;
  student_name: string;
  admission_no: string;
  class_label: string;
  guardian_name: string;
  guardian_phone: string;
  /** F53 — sent by the guardian; empty when the guardian comes. */
  person_name: string;
  /** Who came. */
  collected_by: string;
  /** Collected without a request. */
  walk_in: boolean;
  /** False when this person may no longer collect the child. */
  allowed: boolean;
};

export type Collector = { kind: 'guardian' | 'person'; id: string };
type CollectorRow = {
  id: string;
  name: string;
  phone: string;
  allowed: boolean;
  /** The office noted this name as somebody who must not collect the child. */
  blocked: boolean;
};
/** F53 — what the office sees before it lets a child go. */
export type Collectors = {
  student_name: string;
  admission_no: string;
  class_label: string;
  guardians: CollectorRow[];
  people: (CollectorRow & { relation: string; photo: FileRef })[];
  blocked: { id: string; name: string; note: string }[];
  today: {
    collected: { at: string | null; by: string } | null;
    request: { time: string; status: PickupStatus; collector_id: string } | null;
  };
};

export type PickupView = 'upcoming' | 'past';
export type PickupAction = 'approve' | 'decline';

const BASE = '/v1/admin/pickups';
const of = (studentId: string) => `/v1/admin/collectors/${encodeURIComponent(studentId)}`;

export const pickupsApi = {
  list: (view: PickupView) => request<{ data: Pickup[] }>(`${BASE}?view=${view}`),
  act: (id: string, action: PickupAction, note = '') =>
    request<{ ok: true }>(`${BASE}/${encodeURIComponent(id)}/${action}`, 'POST', { note }),
  collectors: (studentId: string) => request<Collectors>(of(studentId)),
  collect: (studentId: string, who: Collector) => request<{ ok: true }>(`${of(studentId)}/collected`, 'POST', who),
  removePerson: (studentId: string, id: string) =>
    request<{ ok: true }>(`${of(studentId)}/people/${encodeURIComponent(id)}`, 'DELETE'),
  addBlocked: (studentId: string, input: { name: string; note: string }) =>
    request<{ id: string }>(`${of(studentId)}/blocked`, 'POST', input),
  removeBlocked: (studentId: string, id: string) =>
    request<{ ok: true }>(`${of(studentId)}/blocked/${encodeURIComponent(id)}`, 'DELETE'),
};
