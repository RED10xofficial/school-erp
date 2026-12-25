/** F47 — files added to announcements, and opening them. */
import type { ApiError } from './auth-api';

export type FileRef = { id: string; name: string; type: string; size: number };

export const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;
/** Wide enough to read a photographed page. */
const PHOTO_SIDE = 2000;
export const FILE_ACCEPT = 'application/pdf,image/jpeg,image/png';

/** A smaller JPEG, turned the right way up; the photo itself when it is small already. */
async function smaller(file: File): Promise<Blob | null> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!picture) return null;
  const scale = Math.min(1, PHOTO_SIDE / Math.max(picture.width, picture.height));
  if (scale === 1 && file.size <= 1024 * 1024) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const context = canvas.getContext('2d');
  if (!context) return file;
  // JPEG has no see-through parts; without this they would turn black.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.85));
}

type Failed = { ok: false; error: string };

export async function uploadFile(file: File): Promise<{ ok: true; file: FileRef } | Failed> {
  const data = file.type.startsWith('image/') ? await smaller(file) : file;
  if (!data) return { ok: false, error: 'files.error.type' };
  if (data.size > MAX_BYTES) return { ok: false, error: 'files.error.size' };
  try {
    const res = await fetch('/v1/files', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
      body: data,
    });
    const body = (await res.json().catch(() => ({}))) as FileRef & ApiError;
    if (res.ok) return { ok: true, file: body };
    if (res.status === 413) return { ok: false, error: 'files.error.size' };
    if (body.error?.code === 'BAD_FILE') return { ok: false, error: 'files.error.type' };
    if (body.error?.code === 'TOO_MANY_FILES') return { ok: false, error: 'files.error.daily' };
  } catch {
    // No connection: the same advice as any other failure.
  }
  return { ok: false, error: 'files.error.add' };
}

/** The file as an address that only this page can use. The caller releases it. */
export async function loadFile(file: FileRef): Promise<string | null> {
  try {
    const res = await fetch(`/v1/files/${encodeURIComponent(file.id)}`, { credentials: 'include' });
    return res.ok ? URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: file.type })) : null;
  } catch {
    return null;
  }
}

export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
