import type { ApiError } from './auth-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, { credentials: 'include', ...init });
  const body = (await res.json()) as T & ApiError;
  if (!res.ok) return { ok: false, status: res.status, body };
  return { ok: true, body };
}

function jsonHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json' };
}

export type ServiceStatus = 'open' | 'closed';

export type ServiceAudience = 'school' | 'classes';

export type ServiceOffer = {
  id: string;
  title: string;
  description: string | null;
  capacity: number;
  status: ServiceStatus;
  audience: ServiceAudience;
  class_ids: string[];
  /** F14 — per-student fee in paise; null = free. */
  fee_amount_paise: number | null;
  enrolled_count: number;
  waitlist_count: number;
  created_at: string;
  updated_at: string | null;
};

export type ServiceOfferPage = {
  data: ServiceOffer[];
};

export type ServicePromoteResult = {
  service_id: string;
  student_id: string;
  promoted_from_waitlist: boolean;
  enrolment_id?: string;
};

export const servicesApi = {
  list() {
    return request<ServiceOfferPage>('/v1/admin/services');
  },
  create(input: {
    title: string;
    description?: string | null;
    capacity: number;
    status?: ServiceStatus;
    audience?: ServiceAudience;
    class_ids?: string[];
    fee_amount_paise?: number | null;
  }) {
    return request<ServiceOffer>('/v1/admin/services', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(input),
    });
  },
  update(
    serviceId: string,
    input: {
      title?: string;
      description?: string | null;
      capacity?: number;
      status?: ServiceStatus;
      audience?: ServiceAudience;
      class_ids?: string[];
      fee_amount_paise?: number | null;
    },
  ) {
    return request<ServiceOffer>(`/v1/admin/services/${serviceId}`, {
      method: 'PATCH',
      headers: jsonHeaders(),
      body: JSON.stringify(input),
    });
  },
  promoteWaitlist(serviceId: string) {
    return request<ServicePromoteResult>(`/v1/admin/services/${serviceId}/waitlist/promote`, {
      method: 'POST',
    });
  },
};
