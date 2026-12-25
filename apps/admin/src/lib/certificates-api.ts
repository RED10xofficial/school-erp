import { request } from './request';

export const CERTIFICATE_TYPES = ['bonafide', 'conduct', 'fee', 'transfer'] as const;
export type CertificateType = (typeof CERTIFICATE_TYPES)[number];
export type PrintLanguage = 'en' | 'ml';

export type CertificateRow = {
  id: string;
  type: CertificateType;
  student_id: string;
  student_name: string;
  admission_no: string;
  class_label: string;
  has_left: boolean;
  /** Null when the office started it. */
  asked_by: string | null;
  purpose: string;
  fee_year: string | null;
  status: 'open' | 'issued' | 'refused' | 'cancelled' | 'withdrawn';
  created_at: string;
  closed_at: string | null;
  reply: string;
  number: string | null;
};

export type CertificateList = { waiting: CertificateRow[]; data: CertificateRow[]; next: string | null };

export type CertificateDraft = {
  type: CertificateType;
  admission_no: string;
  has_left: boolean;
  /** Only the details this certificate shows, in print order. */
  fields: Record<string, string>;
  required: string[];
  fee_year: string | null;
  fee_years: string[];
  fees: { due_id: string; title: string; paise: number }[];
  school_name: string;
  unpaid_paise: number;
  bus: boolean;
  earlier: string[];
};

export type IssueInput = {
  request_id: string | null;
  student_id: string;
  type: CertificateType;
  fields: Record<string, string>;
  fee_year: string | null;
  due_ids: string[];
  note: string;
};

export const DATE_FIELDS = ['date_of_birth', 'admitted_on', 'left_on'];

const BASE = '/v1/admin/certificates';
const path = (id: string, action: string) => `${BASE}/${encodeURIComponent(id)}/${action}`;

export const certificatesApi = {
  list: (before?: string) =>
    request<CertificateList>(before ? `${BASE}?before=${encodeURIComponent(before)}` : BASE),
  draft: (studentId: string, type: CertificateType, feeYear?: string | null) => {
    const query = new URLSearchParams({ student_id: studentId, type, ...(feeYear ? { fee_year: feeYear } : {}) });
    return request<CertificateDraft>(`${BASE}/draft?${query}`);
  },
  issue: (body: IssueInput) => request<{ id: string; number: string }>(BASE, 'POST', body),
  refuse: (id: string, reason: string) => request<{ ok: true }>(path(id, 'refuse'), 'POST', { reason }),
  withdraw: (id: string, reason: string) => request<{ ok: true }>(path(id, 'withdraw'), 'POST', { reason }),
  page: (id: string, language: PrintLanguage) => request<{ html: string }>(`${path(id, 'print')}?lang=${language}`),
};

const KNOWN_ERRORS = [
  'MISSING_FIELDS',
  'BAD_DATES',
  'NO_PAYMENTS',
  'HAS_LEFT',
  'ALREADY_ISSUED',
  'NOT_OPEN',
  'NOT_ISSUED',
];

/** Key of the message for a refused save. */
export const saveError = (code?: string) =>
  `admin.certificates.error.${code && KNOWN_ERRORS.includes(code) ? code : 'save'}`;
