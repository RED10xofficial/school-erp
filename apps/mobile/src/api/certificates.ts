import { apiFetch } from './http';

export type CertificateType = 'bonafide' | 'conduct' | 'fee' | 'transfer';
export type CertificateStatus = 'open' | 'issued' | 'refused' | 'cancelled' | 'withdrawn';

export type Certificate = {
  id: string;
  type: CertificateType;
  student_name: string;
  purpose: string;
  fee_year: string | null;
  status: CertificateStatus;
  created_at: string;
  closed_at: string | null;
  reply: string;
  number: string | null;
};

export type CertificatesView = {
  /** Children who have left are included, with fewer types. */
  children: { student_id: string; name: string; types: CertificateType[] }[];
  fee_years: string[];
  data: Certificate[];
};

const BASE = '/v1/linked-contact/certificates';

export function listCertificatesMobile(token: string) {
  return apiFetch(BASE, { method: 'GET' }, token);
}

export function askCertificateMobile(
  token: string,
  payload: { student_id: string; type: CertificateType; purpose: string; fee_year: string | null },
) {
  return apiFetch(BASE, { method: 'POST', body: JSON.stringify(payload) }, token);
}

export function cancelCertificateMobile(token: string, id: string) {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}/cancel`, { method: 'POST' }, token);
}

/** The certificate as a page, to turn into a PDF. */
export function getCertificatePageMobile(token: string, id: string, language: string) {
  const lang = language === 'ml' ? 'ml' : 'en';
  return apiFetch(`${BASE}/${encodeURIComponent(id)}/print?lang=${lang}`, { method: 'GET' }, token);
}
