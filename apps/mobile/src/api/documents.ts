/** F57 — documents the school asks for, and the school handbook. */
import type { FileRef } from './files';
import { apiFetch } from './http';

export type DocumentType = 'birth' | 'transfer' | 'vaccination' | 'marks' | 'photo' | 'address' | 'other';
export type DocumentStatus = 'missing' | 'sent' | 'accepted' | 'returned';
export type ChildDocument = {
  id: string;
  type: DocumentType;
  /** Written by the school, only for the type "other". */
  title: string;
  note: string;
  due_on: string | null;
  /** Null: while the child is at the school. */
  keep_months: number | null;
  status: DocumentStatus;
  can_send: boolean;
  files: FileRef[];
  /** Why the school sent it back. */
  reason: string | null;
  sent_at: string | null;
  by_office: boolean;
  delete_on: string | null;
};
export type HandbookItem = { id: string; title: string; file: FileRef };
export type ChildDocuments = { data: ChildDocument[]; handbook: HandbookItem[] };

const BASE = '/v1/linked-contact/documents';

export function getDocumentsMobile(token: string) {
  return apiFetch(BASE, { method: 'GET' }, token);
}

/** The whole new list of files. */
export function sendDocumentMobile(token: string, id: string, files: string[]) {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ files }) }, token);
}

export function takeBackDocumentMobile(token: string, id: string) {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' }, token);
}
