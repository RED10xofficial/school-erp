import { apiFetch } from './http';

export type LeaveApplicationStatus = 'pending' | 'approved' | 'rejected';

export type LeaveApplication = {
  id: string;
  student_id: string;
  student_display_name: string;
  admission_no?: string;
  class_name: string;
  division_name: string;
  start_date: string;
  end_date: string;
  reason: string;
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
  payload: { start_date: string; end_date: string; reason: string },
) {
  return apiFetch('/v1/linked-contact/leave-applications', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, token);
}

export async function updateLinkedContactLeaveApplicationMobile(
  token: string,
  applicationId: string,
  payload: { start_date: string; end_date: string; reason: string },
) {
  return apiFetch(
    `/v1/linked-contact/leave-applications/${encodeURIComponent(applicationId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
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

export async function listTeacherLeaveApplicationsMobile(token: string) {
  return apiFetch('/v1/teacher/leave-applications?status=pending', { method: 'GET' }, token);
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
