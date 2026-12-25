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

export type AdminAudience =
  | 'school'
  | 'class'
  | 'division'
  | 'student'
  | 'all_teachers'
  | 'teacher'
  | 'fee_overdue'
  | 'custom_group';

export type AdminAnnouncementSummary = {
  id: string;
  title: string;
  body: string;
  published_at: string;
  audience: AdminAudience;
  class_id: string | null;
  division_id: string | null;
  student_id: string | null;
  teacher_id: string | null;
  min_days_overdue: number | null;
  group_id: string | null;
  /** The group's name when this was published; the group may since be renamed or deleted. */
  group_name: string | null;
  in_reply_to: string | null;
  author_user_id: string;
  author_display_name?: string;
  /** F38 — readers are asked to confirm it. */
  needs_ack: boolean;
  /** F38 — the last day it stays on top; null once that day has passed. */
  pinned_until: string | null;
  files: FileRef[];
};

/** F38 — school dates and times: `publish_at` is YYYY-MM-DDTHH:MM, null = now. */
export type AnnounceOptions = { publish_at: string | null; needs_ack: boolean; pinned_until: string | null };

export type AnnouncementReader = {
  id: string;
  name: string;
  class_label: string | null;
  guardian: string | null;
  unreachable: boolean;
  read_at: string | null;
  read_by: string | null;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
};

export type AnnouncementReaders = {
  kind: 'families' | 'teachers';
  needs_ack: boolean;
  /** False once the school no longer keeps who opened it (180 days). */
  tracked: boolean;
  rows: AnnouncementReader[];
};

type Changed = { announcement: AdminAnnouncementSummary };

export type AdminAnnouncementPage = {
  data: AdminAnnouncementSummary[];
  next_cursor: string | null;
};

export type CreateAdminAnnouncementRequest = {
  title: string;
  body: string;
  audience: AdminAudience;
  class_id?: string;
  division_id?: string;
  student_id?: string;
  teacher_id?: string;
  min_days_overdue?: number;
  group_id?: string;
  in_reply_to?: string;
  file_ids?: string[];
} & Partial<AnnounceOptions>;

export type AdminAnnouncementCreateResult = {
  scheduled: boolean;
  announcement: AdminAnnouncementSummary;
  delivered_count: number;
  skipped_count: number;
};

/** F25 — counts only; `available` is false while the school has no fees recorded. */
export type FeeOverduePreview = {
  available: boolean;
  student_count: number;
  deliverable_count: number;
  skipped_count: number;
};

export const announcementsApi = {
  feeOverduePreview: (query: string) =>
    request<FeeOverduePreview>(`/v1/admin/announcements/segments/fee-overdue/preview?${query}`),
  list: (cursor?: string | null, limit = 20) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set('cursor', cursor);
    return request<AdminAnnouncementPage>(`/v1/admin/announcements?${params}`);
  },
  create: (body: CreateAdminAnnouncementRequest) =>
    request<AdminAnnouncementCreateResult>('/v1/admin/announcements', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
  readers: (id: string) => request<AnnouncementReaders>(`/v1/admin/announcements/${encodeURIComponent(id)}/readers`),
  scheduled: () => request<{ data: AdminAnnouncementSummary[] }>('/v1/admin/announcements/scheduled'),
  updateScheduled: (id: string, body: { title: string; body: string; file_ids: string[] } & AnnounceOptions) =>
    request<Changed>(`/v1/admin/announcements/${encodeURIComponent(id)}/schedule`, {
      method: 'PUT',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
  cancelScheduled: (id: string) =>
    request<Changed>(`/v1/admin/announcements/${encodeURIComponent(id)}/schedule`, { method: 'DELETE' }),
  pin: (id: string, pinnedUntil: string | null) =>
    request<Changed>(`/v1/admin/announcements/${encodeURIComponent(id)}/pin`, {
      method: 'PUT',
      headers: jsonHeaders(),
      body: JSON.stringify({ pinned_until: pinnedUntil }),
    }),
};
