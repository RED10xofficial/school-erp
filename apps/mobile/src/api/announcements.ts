import { apiFetch } from './http';
import { parentInboxPath, type ParentInboxParams } from './inbox-query';
import type { LinkedChildSummary } from './parent';

export type { AnnouncementTypeFilter, ParentInboxParams } from './inbox-query';

export type AnnouncementSummary = {
  id: string;
  title: string;
  body: string;
  published_at: string;
  scope: string;
  class_id: string;
  division_id: string;
  author_display_name: string;
  /** F21 — Marks filter; older servers omit it (treated as general). */
  announcement_type?: 'general' | 'marks';
};

export type TeacherAnnouncementPage = {
  class_id: string;
  division_id: string;
  data: AnnouncementSummary[];
  next_cursor: string | null;
};

export type AdminAnnouncementInboxSummary = {
  id: string;
  title: string;
  body: string;
  published_at: string;
  audience: string;
  author_display_name?: string;
};

export type TeacherAnnouncementInboxPage = {
  data: AdminAnnouncementInboxSummary[];
  next_cursor: string | null;
};

export type TeacherAnnouncementCreateResult = {
  announcement: AnnouncementSummary;
  delivered_count: number;
  skipped_count: number;
};

export type LinkedContactAnnouncementPage = {
  student: LinkedChildSummary;
  data: AnnouncementSummary[];
  total?: number;
  next_cursor: string | null;
};


export async function listTeacherAnnouncementsMobile(token: string) {
  return apiFetch('/v1/teacher/announcements', { method: 'GET' }, token);
}

export async function listTeacherAnnouncementInboxMobile(token: string) {
  return apiFetch('/v1/teacher/announcements/inbox', { method: 'GET' }, token);
}

export async function createTeacherAnnouncementMobile(
  token: string,
  payload: { title: string; body: string },
) {
  return apiFetch(
    '/v1/teacher/announcements',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export async function listLinkedContactAnnouncementsMobile(token: string, params: ParentInboxParams = {}) {
  return apiFetch(parentInboxPath(params), { method: 'GET' }, token);
}
