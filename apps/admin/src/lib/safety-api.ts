import type { FileRef } from './files-api';
import { request } from './request';

export type CaseKind = 'report' | 'concern';
export type CaseStatus = 'new' | 'handling' | 'closed' | 'cancelled';
type Role = 'SubjectTeacher' | 'LinkedContact';

/** Holds no writer and no text: those are read by opening the case. */
export type CaseRow = {
  id: string;
  kind: CaseKind;
  topic: string;
  student_name: string;
  class_label: string;
  principal_only: boolean;
  escalated: boolean;
  status: CaseStatus;
  created_at: string;
  due_at: string;
};

export type ReadMessage = { id: string; name: string | null; role: Role; body: string; files: FileRef[]; created_at: string };

export type CaseDetail = CaseRow & {
  student_id: string;
  from: { role: Role; name: string | null; phone: string | null };
  details: string;
  closed_at: string | null;
  replies: { text: string; at: string }[];
  report: { thread_id: string; subject_name: string; messages: (ReadMessage & { reported: boolean })[] } | null;
};

export type CaseList = { has_principal: boolean; with_principal: number; data: CaseRow[] };
export type CaseAction = { action: 'handle' } | { action: 'to_principal' } | { action: 'answer'; reply: string };

/** Child, subject and reason are null while only the principal may know them. */
export type AccessRow = {
  id: string;
  opened_at: string;
  opened_by: string;
  student_name: string | null;
  subject_name: string | null;
  reason: string | null;
  hidden: boolean;
  /** The hour is still running, and it is this account's. */
  readable: boolean;
};
export type AccessList = { has_principal: boolean; is_principal: boolean; data: AccessRow[] };

const CASES = '/v1/admin/cases';
const ACCESS = '/v1/admin/chat-access';
const id = encodeURIComponent;

export const safetyApi = {
  cases: () => request<CaseList>(CASES),
  one: (caseId: string) => request<CaseDetail>(`${CASES}/${id(caseId)}`),
  act: (caseId: string, input: CaseAction) =>
    request<Pick<CaseRow, 'status' | 'principal_only'>>(`${CASES}/${id(caseId)}/action`, 'POST', input),
  openings: () => request<AccessList>(ACCESS),
  chatsOf: (studentId: string) =>
    request<{ data: { thread_id: string; subject_name: string }[] }>(`${ACCESS}/students/${id(studentId)}`),
  open: (input: { thread_id: string; reason: string; hidden: boolean }) =>
    request<{ id: string; ends_at: string }>(ACCESS, 'POST', input),
  read: (accessId: string) =>
    request<{ ends_at: string; more: boolean; data: ReadMessage[] }>(`${ACCESS}/${id(accessId)}/messages`),
  tellFamily: (accessId: string) => request<{ hidden: boolean }>(`${ACCESS}/${id(accessId)}/tell-family`, 'POST'),
};
