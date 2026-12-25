import type { ApiError } from './auth-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, { credentials: 'include', ...init });
  const body = (await res.json().catch(() => ({}))) as T & ApiError;
  if (!res.ok) return { ok: false, status: res.status, body };
  return { ok: true, body };
}

export const CONSENT_PURPOSES = ['core', 'photos', 'ai', 'marketing'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
export type ConsentStatus = 'accepted' | 'withdrawn' | 'none';

export type ConsentRow = {
  student_id: string;
  name: string;
  class_name: string;
  division_name: string;
  primary_guardian: string | null;
  frozen: boolean;
} & Record<ConsentPurpose, ConsentStatus>;

export type ConsentLogEntry = {
  purpose: ConsentPurpose;
  guardian: string | null;
  notice_version: string;
  language: 'en' | 'ml' | null;
  accepted_at: string | null;
  revoked_at: string | null;
  ended_by: 'guardian' | 'school' | null;
};

export type PrivacyContact = { name: string; email: string; phone: string };

export type RetentionType = 'chat' | 'announcements' | 'leave' | 'homework' | 'meetings' | 'cases' | 'audit';
/** Months; null keeps the data until the office chooses a period. */
export type RetentionPeriods = Record<RetentionType, number | null>;

export type RetentionView = {
  types: {
    type: RetentionType;
    months: number | null;
    options: (number | null)[];
    /** First day on which old data may be deleted; null when nothing is deleted by the clean-up. */
    cleanup_starts_at: string | null;
  }[];
  last_cleanup: { at: string; deleted: Record<Exclude<RetentionType, 'audit'>, number> } | null;
};

export type DataRequestStatus = 'open' | 'done' | 'refused' | 'cancelled';

export type DataRequestRow = {
  id: string;
  type: 'correction' | 'erasure' | 'complaint';
  student_id: string;
  student_name: string;
  class_name: string;
  division_name: string;
  guardian: { name: string; phone: string | null; email: string } | null;
  details: string;
  status: DataRequestStatus;
  created_at: string;
  due_at: string;
  closed_at: string | null;
  reply: string | null;
  replied_at: string | null;
  /** F31 — an erasure waiting to run: the first day it can happen. */
  erase_on: string | null;
  /** Deletion has begun and can no longer be stopped. */
  erasing: boolean;
  erased: boolean;
};

export type ErasurePreview = {
  erase_on: string;
  deletes: Record<'messages' | 'leave' | 'bus' | 'services' | 'announcements' | 'cases', number>;
  guardians: { name: string; outcome: 'erased' | 'kept' | 'staff' }[];
  outstanding_paise: number;
};

const erasurePath = (id: string) => `/v1/admin/privacy/requests/${encodeURIComponent(id)}/erasure`;

export const privacyApi = {
  requests: () => request<{ data: DataRequestRow[] }>('/v1/admin/privacy/requests'),
  answerRequest: (id: string, outcome: 'done' | 'refused', reply: string) =>
    request<Pick<DataRequestRow, 'status' | 'reply' | 'closed_at'>>(
      `/v1/admin/privacy/requests/${encodeURIComponent(id)}/answer`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ outcome, reply }),
      },
    ),
  erasurePreview: (id: string) => request<ErasurePreview>(erasurePath(id)),
  scheduleErasure: (id: string, reply: string) =>
    request<{ erase_on: string }>(erasurePath(id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reply }),
    }),
  stopErasure: (id: string) => request<{ status: DataRequestStatus }>(erasurePath(id), { method: 'DELETE' }),
  retention: () => request<RetentionView>('/v1/admin/privacy/retention'),
  saveRetention: (periods: Partial<RetentionPeriods>) =>
    request<RetentionView>('/v1/admin/privacy/retention', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(periods),
    }),
  consents: () => request<{ data: ConsentRow[] }>('/v1/admin/privacy/consents'),
  log: (studentId: string) =>
    request<{ data: ConsentLogEntry[] }>(`/v1/admin/privacy/consents/${encodeURIComponent(studentId)}/log`),
  contact: () => request<{ contact: PrivacyContact | null }>('/v1/admin/privacy/contact'),
  saveContact: (contact: PrivacyContact) =>
    request<{ contact: PrivacyContact }>('/v1/admin/privacy/contact', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(contact),
    }),
};
