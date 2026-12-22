import type { ApiError } from './auth-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, method = 'GET', payload?: unknown): Promise<ApiResult<T>> {
  const res = await fetch(`/v1/admin/announcement-groups${path}`, {
    method,
    credentials: 'include',
    ...(payload === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  });
  if (res.status === 204) return { ok: true, body: undefined as T };
  const body = (await res.json()) as T & ApiError;
  return res.ok ? { ok: true, body } : { ok: false, status: res.status, body };
}

/** F23 — a named list of students the office can announce to. */
export type AnnouncementGroup = {
  id: string;
  name: string;
  student_ids: string[];
  created_at: string;
  updated_at: string;
};

export type AnnouncementGroupInput = { name: string; student_ids: string[] };

export type AnnouncementGroupPreview = {
  student_count: number;
  deliverable_count: number;
  skipped_count: number;
};

export const GROUP_NAME_MAX = 80;
export const GROUP_MEMBERS_MAX = 500;

export const announcementGroupsApi = {
  list: () => request<{ items: AnnouncementGroup[] }>(''),
  create: (input: AnnouncementGroupInput) => request<AnnouncementGroup>('', 'POST', input),
  update: (id: string, input: AnnouncementGroupInput) =>
    request<AnnouncementGroup>(`/${encodeURIComponent(id)}`, 'PATCH', input),
  remove: (id: string) => request<void>(`/${encodeURIComponent(id)}`, 'DELETE'),
  preview: (id: string) => request<AnnouncementGroupPreview>(`/${encodeURIComponent(id)}/preview`),
};
