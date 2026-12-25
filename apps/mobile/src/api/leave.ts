import type { FileRef } from './files';
import { apiFetch } from './http';

export type LeaveApplicationStatus = 'pending' | 'approved' | 'rejected';

/** Half a day only for a leave of one day (F49). */
export type DayPart = 'full' | 'morning' | 'afternoon';

export type LeaveApplication = {
  id: string;
  student_id: string;
  student_display_name: string;
  admission_no?: string;
  class_name: string;
  division_name: string;
  start_date: string;
  end_date: string;
  day_part: DayPart;
  reason: string;
  /** Medical certificates; gone after `certificates_until`. */
  certificates: FileRef[];
  certificates_until: string | null;
  can_change_certificates: boolean;
  status: LeaveApplicationStatus;
  submitted_at: string;
  admin_override?: boolean;
};

export type LeaveApplicationPage = {
  data: LeaveApplication[];
};

export async function listLinkedContactLeaveApplicationsMobile(token: string) {
  return apiFetch('/v1/linked-contact/leave-applications', { method: 'GET' }, token);
}

export async function createLinkedContactLeaveApplicationMobile(
  token: string,
  payload: { start_date: string; end_date: string; day_part: DayPart; reason: string; files: string[] },
) {
  return apiFetch('/v1/linked-contact/leave-applications', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, token);
}

export async function updateLinkedContactLeaveApplicationMobile(
  token: string,
  applicationId: string,
  payload: { start_date: string; end_date: string; day_part: DayPart; reason: string },
) {
  return apiFetch(
    `/v1/linked-contact/leave-applications/${encodeURIComponent(applicationId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

/** The whole new list of certificates of a leave. */
export async function setLeaveCertificatesMobile(token: string, applicationId: string, files: string[]) {
  return apiFetch(
    `/v1/linked-contact/leave-applications/${encodeURIComponent(applicationId)}/certificates`,
    { method: 'PUT', body: JSON.stringify({ files }) },
    token,
  );
}

export async function deleteLinkedContactLeaveApplicationMobile(
  token: string,
  applicationId: string,
) {
  return apiFetch(
    `/v1/linked-contact/leave-applications/${encodeURIComponent(applicationId)}`,
    { method: 'DELETE' },
    token,
  );
}

/** `recent`: answered, with a last day in the past 30 days or later. */
export async function listTeacherLeaveApplicationsMobile(token: string, status: 'pending' | 'recent') {
  return apiFetch(`/v1/teacher/leave-applications?status=${status}`, { method: 'GET' }, token);
}

export async function decideTeacherLeaveApplicationMobile(
  token: string,
  applicationId: string,
  decision: 'approve' | 'reject',
) {
  return apiFetch(
    `/v1/teacher/leave-applications/${encodeURIComponent(applicationId)}/decision`,
    { method: 'POST', body: JSON.stringify({ decision }) },
    token,
  );
}
