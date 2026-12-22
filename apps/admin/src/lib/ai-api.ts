import type { ApiError } from './auth-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, { credentials: 'include', ...init });
  const text = res.status === 204 ? '' : await res.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = {};
    }
  }
  const body = parsed as T & ApiError;
  if (!res.ok) return { ok: false, status: res.status, body };
  return { ok: true, body };
}

function send<T>(method: string, path: string, body?: unknown) {
  return request<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export type AiSettings = { enabled: boolean; updated_at: string | null; provider: 'demo' | null };

export type AiConsentRow = {
  student_id: string;
  name: string;
  class_name: string;
  division_name: string;
  primary_guardian: string | null;
  status: 'accepted' | 'withdrawn' | 'none';
  accepted_at: string | null;
  revoked_at: string | null;
};

export const aiApi = {
  settings: () => request<AiSettings>('/v1/admin/ai/settings'),
  setEnabled: (enabled: boolean) => send<AiSettings>('PUT', '/v1/admin/ai/settings', { enabled }),
  consents: () => request<{ data: AiConsentRow[] }>('/v1/admin/ai/consents'),
};
