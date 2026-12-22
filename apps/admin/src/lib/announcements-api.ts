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
};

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
};

export type AdminAnnouncementCreateResult = {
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
};
