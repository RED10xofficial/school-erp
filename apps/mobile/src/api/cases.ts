import { apiFetch } from './http';

export const REPORT_REASONS = ['rude', 'unsafe', 'private', 'other'] as const;
export const CONCERN_TOPICS = ['teaching', 'bullying', 'safety', 'staff', 'bus', 'fees', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ConcernTopic = (typeof CONCERN_TOPICS)[number];
export type CaseStatus = 'new' | 'handling' | 'closed' | 'cancelled';

export type OwnCase = {
  id: string;
  kind: 'report' | 'concern';
  topic: string;
  student_name: string;
  details: string;
  /** The reported chat message. */
  message: string | null;
  principal_only: boolean;
  status: CaseStatus;
  created_at: string;
  due_at: string;
  replies: { text: string; at: string }[];
  can_cancel: boolean;
  /** The office answered; the family may still ask the principal. */
  can_escalate: boolean;
};

export type OwnCases = {
  children: { student_id: string; name: string }[];
  /** Without a principal, the office reads serious cases. */
  has_principal: boolean;
  data: OwnCase[];
};

const post = (path: string, token: string, body?: object) =>
  apiFetch(path, { method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) }, token);
const id = encodeURIComponent;

export const listCasesMobile = (token: string) => apiFetch('/v1/my-cases', { method: 'GET' }, token);

export const cancelCaseMobile = (token: string, caseId: string) => post(`/v1/my-cases/${id(caseId)}/cancel`, token);

export const askPrincipalMobile = (token: string, caseId: string) =>
  post(`/v1/linked-contact/concerns/${id(caseId)}/escalate`, token);

export const sendConcernMobile = (
  token: string,
  input: { student_id: string; topic: ConcernTopic; details: string; serious: boolean },
) => post('/v1/linked-contact/concerns', token, input);

export const reportMessageMobile = (
  token: string,
  message: { thread_id: string; id: string },
  input: { reason: ReportReason; note: string },
) => post(`/v1/chat/threads/${id(message.thread_id)}/messages/${id(message.id)}/report`, token, input);
