import type { ApiError } from './auth-api';
import type { FileRef } from './files-api';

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

export type LeaveApplicationStatus = 'pending' | 'approved' | 'rejected';

export type LeaveApplication = {
  id: string;
  student_id: string;
  student_display_name: string;
  admission_no: string;
  class_name: string;
  division_name: string;
  start_date: string;
  end_date: string;
  day_part: 'full' | 'morning' | 'afternoon';
  reason: string;
  /** Medical certificates; gone after `certificates_until`. */
  certificates: FileRef[];
  certificates_until: string | null;
  status: LeaveApplicationStatus;
  submitted_at: string;
  admin_override: boolean;
};

export type LeaveApplicationPage = {
  data: LeaveApplication[];
};

export const leaveApi = {
  list(status: LeaveApplicationStatus | 'all' = 'pending') {
    const q = status === 'pending' ? '' : `?status=${status}`;
    return request<LeaveApplicationPage>(`/v1/admin/leave-applications${q}`);
  },
  async listHistory(): Promise<
    { ok: true; body: LeaveApplicationPage } | { ok: false; status: number; body: ApiError }
  > {
    const [approved, rejected] = await Promise.all([
      request<LeaveApplicationPage>('/v1/admin/leave-applications?status=approved'),
      request<LeaveApplicationPage>('/v1/admin/leave-applications?status=rejected'),
    ]);
    if (!approved.ok) return approved;
    if (!rejected.ok) return rejected;
    const data = [...approved.body.data, ...rejected.body.data].sort((a, b) =>
      b.submitted_at.localeCompare(a.submitted_at),
    );
    return { ok: true, body: { data } };
  },
  decide(applicationId: string, decision: 'approve' | 'reject') {
    return request<{ application: LeaveApplication }>(
      `/v1/admin/leave-applications/${applicationId}/decision`,
      {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ decision }),
      },
    );
  },
};
