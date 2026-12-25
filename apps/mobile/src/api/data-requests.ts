import { apiFetch } from './http';

export type DataRequestType = 'correction' | 'erasure' | 'complaint';
export type DataRequestStatus = 'open' | 'done' | 'refused' | 'cancelled';

export type DataRequest = {
  id: string;
  type: DataRequestType;
  student_name: string;
  details: string;
  status: DataRequestStatus;
  created_at: string;
  due_at: string;
  closed_at: string | null;
  reply: string | null;
  replied_at: string | null;
  /** The day the child's records are erased; set while the erasure waits or runs. */
  erase_on: string | null;
  /** Deletion has begun: too late to cancel. */
  erasing: boolean;
};

export type DataRequestChild = {
  student_id: string;
  name: string;
  /** Only the primary guardian can ask for erasure. */
  can_erase: boolean;
};

export type DataRequestsView = { children: DataRequestChild[]; data: DataRequest[] };

export type MyData = {
  child: {
    name: string;
    admission_no: string;
    class_name: string;
    division_name: string;
    admitted_on: string | null;
  };
  guardian: { name: string; email: string; phone: string | null };
  /** Months; null when the school has set no period. */
  kept_months: Record<'chat' | 'announcements' | 'leave' | 'homework' | 'meetings' | 'cases', number | null>;
  /** F46 — when the principal read a chat about this child, and why. */
  chat_openings: { at: string; reason: string; subject_name: string }[];
};

const BASE = '/v1/linked-contact';

export function getMyDataMobile(token: string) {
  return apiFetch(`${BASE}/my-data`, { method: 'GET' }, token);
}

export function listDataRequestsMobile(token: string) {
  return apiFetch(`${BASE}/data-requests`, { method: 'GET' }, token);
}

export function createDataRequestMobile(
  token: string,
  payload: { student_id: string; type: DataRequestType; details: string },
) {
  return apiFetch(`${BASE}/data-requests`, { method: 'POST', body: JSON.stringify(payload) }, token);
}

export function cancelDataRequestMobile(token: string, id: string) {
  return apiFetch(`${BASE}/data-requests/${encodeURIComponent(id)}/cancel`, { method: 'POST' }, token);
}
