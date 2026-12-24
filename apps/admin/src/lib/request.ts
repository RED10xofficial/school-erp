import type { ApiError } from './auth-api';

export type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

/** JSON call to the API. Never throws: no connection gives `status: 0`. */
export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method,
      credentials: 'include',
      ...(body === undefined
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const parsed = (await res.json().catch(() => ({}))) as T & ApiError;
    return res.ok ? { ok: true, body: parsed } : { ok: false, status: res.status, body: parsed };
  } catch {
    return { ok: false, status: 0, body: { error: { code: 'NETWORK', message: '' } } };
  }
}
