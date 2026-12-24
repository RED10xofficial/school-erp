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
  /** False when the guardian may no longer collect the child. */
  allowed: boolean;
};

export type PickupView = 'upcoming' | 'past';
export type PickupAction = 'approve' | 'decline' | 'collected';

const BASE = '/v1/admin/pickups';

export const pickupsApi = {
  list: (view: PickupView) => request<{ data: Pickup[] }>(`${BASE}?view=${view}`),
  act: (id: string, action: PickupAction, note = '') =>
    request<{ ok: true }>(`${BASE}/${encodeURIComponent(id)}/${action}`, 'POST', { note }),
};
