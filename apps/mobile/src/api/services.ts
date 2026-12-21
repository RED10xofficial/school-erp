import { apiFetch } from './http';

export type ChildServiceState = 'none' | 'enrolled' | 'waitlisted';

export type LinkedContactServiceOffer = {
  id: string;
  title: string;
  description: string | null;
  capacity: number;
  status: 'open' | 'closed';
  /** F14 — fee per student in paise; null = free. */
  fee_amount_paise?: number | null;
  enrolled_count: number;
  waitlist_count: number;
  seats_remaining: number;
  child_state: ChildServiceState;
  waitlist_position: number | null;
  created_at: string;
  updated_at: string | null;
};

export async function listLinkedContactServicesMobile(token: string) {
  return apiFetch('/v1/linked-contact/services', { method: 'GET' }, token);
}

export async function optInLinkedContactServiceMobile(token: string, serviceId: string) {
  return apiFetch(
    `/v1/linked-contact/services/${serviceId}/opt-in`,
    { method: 'POST' },
    token,
  );
}
