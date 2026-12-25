import type { FileRef } from './files';
import { apiFetch } from './http';
import { parentInboxPath, type ParentInboxParams } from './inbox-query';
import type { LinkedChildSummary } from './parent';

export type { AnnouncementTypeFilter, ParentInboxParams } from './inbox-query';

export type NoticeReceipt = { read_at: string | null; acknowledged_at: string | null };

/** F38 — a school office notice. `receipt` is null when the school no longer records who opened it. */
export type OfficeNotice = {
  id: string;
  title: string;
  body: string;
  pinned?: boolean;
  needs_ack?: boolean;
  receipt?: NoticeReceipt | null;
  files?: FileRef[];
};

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
  from_office?: boolean;
} & Pick<OfficeNotice, 'pinned' | 'needs_ack' | 'receipt' | 'files'>;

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
  /** The last day it stays on top; null when it is not pinned today. */
  pinned_until?: string | null;
} & Pick<OfficeNotice, 'needs_ack' | 'receipt' | 'files'>;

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

const noticePath = (who: 'linked-contact' | 'teacher', id: string, acknowledge: boolean) =>
  `/v1/${who}/announcements/${encodeURIComponent(id)}/${acknowledge ? 'acknowledge' : 'read'}`;

export function saveParentReceiptMobile(token: string, id: string, acknowledge: boolean) {
  return apiFetch(noticePath('linked-contact', id, acknowledge), { method: 'POST' }, token);
}

export function saveTeacherReceiptMobile(token: string, id: string, acknowledge: boolean) {
  return apiFetch(noticePath('teacher', id, acknowledge), { method: 'POST' }, token);
}

export async function createTeacherAnnouncementMobile(
  token: string,
  payload: { title: string; body: string; file_ids: string[] },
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
