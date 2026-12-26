import { apiFetch } from './http';

export type ConsentPurpose = 'core' | 'photos' | 'ai' | 'marketing';

export type PurposeState = {
  purpose: ConsentPurpose;
  status: 'accepted' | 'withdrawn' | 'none';
  accepted_at: string | null;
  notice_version: string;
  /** On the AI purpose only: the outside service, if one is connected. */
  recipient?: { host: string; data_location: string } | null;
  /** False while the school has the feature turned off. */
  available: boolean;
};

export type ParentPrivacyView = {
  student_id: string;
  is_primary_guardian: boolean;
  contact: { name: string; email: string; phone: string } | null;
  purposes: PurposeState[];
};

export function getParentPrivacyMobile(token: string) {
  return apiFetch('/v1/linked-contact/privacy', { method: 'GET' }, token);
}

export function decideConsentMobile(
  token: string,
  studentId: string,
  state: PurposeState,
  granted: boolean,
  language: 'en' | 'ml',
) {
  const body = {
    student_id: studentId,
    purpose: state.purpose,
    granted,
    notice_version: state.notice_version,
    language,
  };
  return apiFetch('/v1/linked-contact/privacy/consents', { method: 'PUT', body: JSON.stringify(body) }, token);
}
