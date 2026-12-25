import { fetch } from 'expo/fetch';

import { resolveApiBase } from '../lib/api-base';
import { getSessionToken } from '../lib/session';
import { apiFetch } from './http';

/** F47 — a PDF or photo of a message, homework or notice. */
export type FileRef = { id: string; name: string; type: string; size: number };

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Longer than other calls: a photo on a slow connection. */
const TIMEOUT_MS = 90_000;

/** The other calls send and read text; this one moves the file itself. */
export async function sendBytes(path: string, init: { method: string; headers?: Record<string, string>; body?: Uint8Array<ArrayBuffer> }) {
  const token = await getSessionToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${resolveApiBase()}${path}`, {
      ...init,
      headers: { ...init.headers, 'X-Client': 'mobile', Authorization: `Bearer ${token ?? ''}` },
      signal: controller.signal,
    });
    return { status: res.status, bytes: new Uint8Array(await res.arrayBuffer()) };
  } finally {
    clearTimeout(timeout);
  }
}

type Uploaded = { ok: true; file: FileRef } | { ok: false; error: string };

/** Never throws; `error` is a text key. */
export async function uploadFileMobile(name: string, bytes: Uint8Array<ArrayBuffer>): Promise<Uploaded> {
  if (bytes.length > MAX_FILE_BYTES) return { ok: false, error: 'files.error.size' };
  try {
    const res = await sendBytes('/v1/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name) },
      body: bytes,
    });
    if (res.status === 201) return { ok: true, file: JSON.parse(new TextDecoder().decode(res.bytes)) as FileRef };
    if (res.status === 413) return { ok: false, error: 'files.error.size' };
    if (res.status === 422) return { ok: false, error: 'files.error.type' };
    if (res.status === 429) return { ok: false, error: 'files.error.daily' };
  } catch {
    // No connection or too slow: the same advice as any other failure.
  }
  return { ok: false, error: 'files.error.add' };
}

export async function downloadFileMobile(id: string): Promise<Uint8Array> {
  const res = await sendBytes(`/v1/files/${encodeURIComponent(id)}`, { method: 'GET' });
  if (res.status !== 200) throw new Error(`file ${res.status}`);
  return res.bytes;
}

export type PhotoConsent = { students: number; not_allowed: string[] };

/** Whose guardian has not allowed photos; without `assignmentId`, in the teacher's own class. */
export function photoConsentMobile(token: string, assignmentId?: string) {
  const query = assignmentId ? `?assignment_id=${encodeURIComponent(assignmentId)}` : '';
  return apiFetch(`/v1/teacher/photo-consent${query}`, { method: 'GET' }, token);
}
