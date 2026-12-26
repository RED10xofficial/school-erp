/** F57 — documents the school asks families for, and the school handbook. */
import type { FileRef } from './files-api';
import { request } from './request';

export const DOCUMENT_TYPES = ['birth', 'transfer', 'vaccination', 'marks', 'photo', 'address', 'other'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
/** Months; "leave" keeps the files while the child is at the school. */
export const KEEP_CHOICES = ['1', '6', '12', '36', 'leave'] as const;

export type DocumentStatus = 'missing' | 'sent' | 'accepted' | 'returned';
export const STATUS_TONE = { missing: 'muted', sent: 'warning', accepted: 'success', returned: 'error' } as const;

export type Audience =
  | { kind: 'all' }
  | { kind: 'class'; class_id: string }
  | { kind: 'division'; division_id: string }
  | { kind: 'student'; student_id: string };

type RequestBase = {
  id: string;
  type: DocumentType;
  title: string;
  due_on: string | null;
  audience: Audience['kind'];
  audience_label: string;
  created_at: string;
  closed_at: string | null;
};
export type DocumentRequestRow = RequestBase & { count: number; counts: Record<DocumentStatus, number> };
export type DocumentChild = {
  student_id: string;
  name: string;
  admission_no: string;
  class_label: string;
  status: DocumentStatus;
};
export type DocumentRequestDetail = RequestBase & { note: string; keep_months: number | null; children: DocumentChild[] };

export type ChildDocument = {
  id: string;
  type: DocumentType;
  title: string;
  note: string;
  due_on: string | null;
  keep_months: number | null;
  status: DocumentStatus;
  files: FileRef[];
  reason: string | null;
  sent_at: string | null;
  by_office: boolean;
  checked_at: string | null;
  delete_on: string | null;
};
export type HandbookItem = { id: string; title: string; file: FileRef; added_at: string };

const BASE = '/v1/admin/document-requests';
const HANDBOOK = '/v1/admin/handbook';
const at = (id: string) => `${BASE}/${encodeURIComponent(id)}`;
const child = (id: string, studentId: string, action: string) =>
  `${at(id)}/children/${encodeURIComponent(studentId)}/${action}`;

export const documentsApi = {
  list: (state: 'open' | 'closed', before?: string | null) =>
    request<{ data: DocumentRequestRow[]; next_before: string | null }>(
      `${BASE}?${new URLSearchParams({ state, ...(before ? { before } : {}) })}`,
    ),
  ask: (body: {
    audience: Audience;
    type: DocumentType;
    title: string;
    note: string;
    due_on: string | null;
    keep_months: number | null;
  }) => request<{ id: string; children: number }>(BASE, 'POST', body),
  detail: (id: string) => request<DocumentRequestDetail>(at(id)),
  remind: (id: string) => request<{ children: number }>(`${at(id)}/remind`, 'POST', {}),
  close: (id: string) => request<{ ok: true }>(`${at(id)}/close`, 'POST', {}),
  ofChild: (studentId: string) =>
    request<{ data: ChildDocument[] }>(`/v1/admin/students/${encodeURIComponent(studentId)}/documents`),
  /** `sentAt` is what was on the screen, so nothing newer is accepted unseen. */
  accept: (id: string, studentId: string, sentAt: string) =>
    request<{ ok: true }>(child(id, studentId, 'accept'), 'POST', { sent_at: sentAt }),
  sendBack: (id: string, studentId: string, sentAt: string, reason: string) =>
    request<{ ok: true }>(child(id, studentId, 'return'), 'POST', { sent_at: sentAt, reason }),
  deleteFiles: (id: string, studentId: string, sentAt: string) =>
    request<{ ok: true }>(child(id, studentId, 'delete-files'), 'POST', { sent_at: sentAt }),
  received: (id: string, studentId: string, files: string[]) =>
    request<{ ok: true }>(child(id, studentId, 'received'), 'POST', { files }),
  handbook: () => request<{ data: HandbookItem[] }>(HANDBOOK),
  addToHandbook: (title: string, file: string) => request<HandbookItem>(HANDBOOK, 'POST', { title, file }),
  removeFromHandbook: (id: string) => request<{ ok: true }>(`${HANDBOOK}/${encodeURIComponent(id)}`, 'DELETE'),
};

const KNOWN_ERRORS = ['NO_CHILDREN', 'NO_AADHAAR', 'BAD_DATE', 'CHANGED', 'CLOSED', 'TOO_MANY'];
/** Key of the message for a refused action. */
export const documentError = (code?: string) =>
  `admin.documents.error.${code && KNOWN_ERRORS.includes(code) ? code : 'save'}`;

type Translate = (key: string, values?: Record<string, unknown>) => string;
export const documentName = (row: { type: DocumentType; title: string }, t: Translate) =>
  row.title || t(`documents.type.${row.type}`);
