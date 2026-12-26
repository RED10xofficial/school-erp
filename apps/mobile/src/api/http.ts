import { resolveApiBase } from '../lib/api-base';
import { getSessionToken } from '../lib/session';
import type { ActiveMode, MeResponse, MeUser } from './auth';

const API_BASE = resolveApiBase();
const TIMEOUT_MS = 12_000;

type ErrorEnvelope = { error?: { code?: string; message?: string; left?: number } };

type ApiBody = ErrorEnvelope &
  Partial<MeResponse> & { access_token?: string; active_mode?: ActiveMode; user?: MeUser };

export type ApiResult = { ok: boolean; status: number; body: ApiBody };

/** Thrown by `request`. `status: 0` means the network or timeout failed before a response. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'ApiError';
  }

  get isNetwork() {
    return this.status === 0;
  }
}

async function send(
  path: string,
  init: RequestInit,
  token?: string | null,
  timeoutMs = TIMEOUT_MS,
): Promise<ApiResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const headers = new Headers(init.headers);
  headers.set('X-Client', 'mobile');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  try {
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers, signal: controller.signal });
    const text = await res.text();
    let body: ApiBody = {};
    if (text) {
      try {
        body = JSON.parse(text) as ApiBody;
      } catch {
        body = { error: { code: 'INVALID_RESPONSE' } };
      }
    }
    return { ok: res.ok, status: res.status, body };
  } catch {
    // No user-facing message here: screens show their own translated network copy.
    return { ok: false, status: 0, body: { error: { code: 'NETWORK_ERROR' } } };
  } finally {
    clearTimeout(timeout);
  }
}

/** Result-style call used by the per-domain endpoint functions. Never throws. */
export function apiFetch(
  path: string,
  init: RequestInit,
  token?: string | null,
  /** Only for calls that are slow by nature, such as writing a draft. */
  timeoutMs?: number,
): Promise<ApiResult> {
  return send(path, init, token, timeoutMs);
}

type Endpoint = (token: string) => Promise<ApiResult>;

/** Runs a per-domain endpoint with the stored session token. Resolves the body or throws `ApiError`. */
export async function callAuthed<T>(endpoint: Endpoint): Promise<T> {
  const token = await getSessionToken();
  if (!token) throw new ApiError(401, 'UNAUTHENTICATED');
  const { ok, status, body } = await endpoint(token);
  if (!ok) throw new ApiError(status, body.error?.code ?? 'REQUEST_FAILED', body.error?.message);
  return body as T;
}

/** Parent read whose 403 means consent is frozen for the active child — a state, not an error. */
export type Consented<T> = { frozen: true } | { frozen: false; data: T };

export async function callConsented<T>(endpoint: Endpoint): Promise<Consented<T>> {
  try {
    return { frozen: false, data: await callAuthed<T>(endpoint) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return { frozen: true };
    throw error;
  }
}

/** Consent-gated `{ data: T[] }` page flattened for list screens (frozen → empty list). */
export async function callConsentedList<T>(endpoint: Endpoint): Promise<{ frozen: boolean; items: T[] }> {
  const result = await callConsented<{ data?: T[] }>(endpoint);
  return result.frozen ? { frozen: true, items: [] } : { frozen: false, items: result.data.data ?? [] };
}
