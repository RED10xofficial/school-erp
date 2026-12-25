import type { ApiError } from './auth-api';
import type { FeeDue, FeeDueStatus } from './fees-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, { credentials: 'include', ...init });
  if (res.status === 204) {
    if (!res.ok) return { ok: false, status: res.status, body: {} };
    return { ok: true, body: undefined as T };
  }
  const body = (await res.json()) as T & ApiError;
  if (!res.ok) return { ok: false, status: res.status, body };
  return { ok: true, body };
}

function jsonHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json' };
}

export type Teacher = {
  id: string;
  display_name: string;
  email: string;
  status: string;
};

export type TeacherHandoverSummary = {
  teaching_assignments: Array<{ id: string; class_label: string; subject_name: string }>;
  class_teacher_of: string | null;
  chat_thread_count: number;
};

export type Admin = {
  id: string;
  display_name: string;
  email: string;
  status: string;
};

export type LinkedContact = {
  id: string;
  display_name: string;
  email: string;
  phone: string | null;
  status: string;
  linked_student_names?: string[];
};

export type StudentAdmin = {
  id: string;
  name: string;
  admission_no: string;
  class_id: string;
  division_id: string;
  status: string;
  primary_guardian: {
    link_id: string;
    linked_contact_id: string;
    display_name: string;
    link_status: string;
  };
};

export type GuardianFlags = { is_fee_payer: boolean; can_pickup: boolean; is_restricted: boolean };

export type StudentGuardian = GuardianFlags & {
  link_id: string;
  linked_contact_id: string;
  display_name: string;
  email: string;
  phone: string | null;
  is_primary_guardian: boolean;
  link_status: string;
};

export type AdminStudentProfile = {
  student: {
    id: string;
    name: string;
    admission_no: string;
    status: string;
    admitted_on: string;
    frozen: boolean;
    class_id: string;
    division_id: string;
    class_name: string;
    division_name: string;
    class_label: string;
    /** The latest first. */
    past_classes: { school_year: string; class_label: string }[];
  };
  primary_guardian: {
    link_id: string;
    linked_contact_id: string;
    display_name: string;
    email: string;
    phone: string | null;
    link_status: string;
  };
  guardians: StudentGuardian[];
  class_teacher: { display_name: string; email: string } | null;
  extra_services: {
    enrolled: Array<{
      service_id: string;
      title: string;
      enrolled_at: string;
      payment:
        | { available: false }
        | {
            available: true;
            due_id: string;
            status: FeeDueStatus;
            amount_paise: number;
            amount_paid_paise: number;
            remaining_paise: number;
            last_channel: 'razorpay' | 'cash' | null;
          };
    }>;
    waitlisted: Array<{ service_id: string; title: string; position: number; joined_at: string }>;
  };
  leave: {
    total_applications: number;
    approved_days: number;
    pending_count: number;
    approved_count: number;
    rejected_count: number;
    recent: Array<{
      id: string;
      start_date: string;
      end_date: string;
      status: string;
      reason: string;
    }>;
  };
  fees: {
    available: true;
    totals: { outstanding_paise: number; paid_paise: number; open_count: number };
    dues: FeeDue[];
  };
};

export type ClassKind = 'standard' | 'special';

export type ClassWithDivisions = {
  id: string;
  name: string;
  grade: string;
  kind: ClassKind;
  divisions: { id: string; class_id: string; name: string }[];
};

export type Subject = { id: string; name: string };

export type ClassTeacher = {
  id: string;
  teacher_id: string;
  class_id: string;
  division_id: string;
};

export type TeachingAssignment = {
  id: string;
  teacher_id: string;
  class_id: string;
  division_id: string;
  subject_id: string;
  starts_on: string;
  ends_on: string | null;
};

export const rosterApi = {
  listTeachers: () => request<{ items: Teacher[] }>('/v1/admin/roster/teachers'),
  createTeacher: (body: { email: string; display_name: string; password: string }) =>
    request<Teacher>('/v1/admin/roster/teachers', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
  deactivateTeacher: (id: string, handoverToTeacherId?: string) =>
    request<Teacher>(`/v1/admin/roster/teachers/${id}/deactivate`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(handoverToTeacherId ? { handover_to_teacher_id: handoverToTeacherId } : {}),
    }),
  resetTeacherPassword: (id: string, password: string) =>
    request<void>(`/v1/admin/roster/teachers/${id}/reset-password`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ password }),
    }),
  getTeacherHandover: (id: string) => request<TeacherHandoverSummary>(`/v1/admin/roster/teachers/${id}/handover`),
  handOverTeacher: (id: string, toTeacherId: string) =>
    request(`/v1/admin/roster/teachers/${id}/handover`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ to_teacher_id: toTeacherId }),
    }),

  listAdmins: () => request<{ items: Admin[] }>('/v1/admin/roster/admins'),
  createAdmin: (body: { email: string; display_name: string; password: string }) =>
    request<Admin>('/v1/admin/roster/admins', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
  deactivateAdmin: (id: string) =>
    request<Admin>(`/v1/admin/roster/admins/${id}/deactivate`, { method: 'POST' }),

  listLinkedContacts: () => request<{ items: LinkedContact[] }>('/v1/admin/roster/linked-contacts'),
  createLinkedContact: (body: {
    email: string;
    display_name: string;
    password: string;
    phone?: string;
  }) =>
    request<LinkedContact>('/v1/admin/roster/linked-contacts', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
  deactivateLinkedContact: (id: string) =>
    request<LinkedContact>(`/v1/admin/roster/linked-contacts/${id}/deactivate`, { method: 'POST' }),
  resetLinkedContactPassword: (id: string, password: string) =>
    request<void>(`/v1/admin/roster/linked-contacts/${id}/reset-password`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ password }),
    }),

  listStudents: ({ left = false } = {}) =>
    request<{ items: StudentAdmin[] }>(`/v1/admin/roster/students${left ? '?left=1' : ''}`),
  getStudentProfile: (studentId: string) =>
    request<AdminStudentProfile>(`/v1/admin/roster/students/${studentId}/profile`),
  createStudent: (body: {
    name: string;
    admission_no: string;
    class_id: string;
    division_id: string;
    primary_guardian:
      | { linked_contact_id: string }
      | { create_linked_contact: { email: string; display_name: string; password: string; phone?: string } };
  }) =>
    request<StudentAdmin>('/v1/admin/roster/students', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
  reassignPrimary: (studentId: string, linkedContactId: string) =>
    request<StudentAdmin>(`/v1/admin/roster/students/${studentId}/reassign-primary`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ linked_contact_id: linkedContactId, consent_purpose: 'processing' }),
    }),
  addGuardian: (body: { student_id: string; linked_contact_id: string } & Partial<GuardianFlags>) =>
    request('/v1/admin/roster/student-links', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
  updateGuardianFlags: (linkId: string, flags: Partial<GuardianFlags>) =>
    request(`/v1/admin/roster/student-links/${linkId}`, {
      method: 'PATCH',
      headers: jsonHeaders(),
      body: JSON.stringify(flags),
    }),
  removeGuardian: (linkId: string) =>
    request(`/v1/admin/roster/student-links/${linkId}`, { method: 'DELETE' }),
  revokePrimary: (linkId: string) =>
    request(`/v1/admin/roster/student-links/${linkId}/revoke-primary`, { method: 'POST' }),

  listClasses: () => request<{ items: ClassWithDivisions[] }>('/v1/admin/roster/classes'),
  createClass: (body: { name: string; grade?: string; kind?: ClassKind }) =>
    request<ClassWithDivisions>('/v1/admin/roster/classes', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
  createDivision: (classId: string, name: string) =>
    request<{ id: string; name: string }>(`/v1/admin/roster/classes/${classId}/divisions`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ name }),
    }),

  listSubjects: () => request<{ items: Subject[] }>('/v1/admin/roster/subjects'),
  createSubject: (name: string) =>
    request<Subject>('/v1/admin/roster/subjects', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ name }),
    }),
  updateSubject: (subjectId: string, name: string) =>
    request<Subject>(`/v1/admin/roster/subjects/${subjectId}`, {
      method: 'PATCH',
      headers: jsonHeaders(),
      body: JSON.stringify({ name }),
    }),
  deleteSubject: (subjectId: string) =>
    request<null>(`/v1/admin/roster/subjects/${subjectId}`, {
      method: 'DELETE',
      headers: jsonHeaders(),
    }),

  listClassTeachers: () => request<{ items: ClassTeacher[] }>('/v1/admin/roster/class-teachers'),
  createClassTeacher: (body: { teacher_id: string; class_id: string; division_id: string }) =>
    request<ClassTeacher>('/v1/admin/roster/class-teachers', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),

  listTeachingAssignments: () =>
    request<{ items: TeachingAssignment[] }>('/v1/admin/roster/teaching-assignments'),
  createTeachingAssignment: (body: {
    teacher_id: string;
    class_id: string;
    division_id: string;
    subject_id: string;
    starts_on: string;
    ends_on?: string | null;
  }) =>
    request<TeachingAssignment>('/v1/admin/roster/teaching-assignments', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }),
  deleteTeachingAssignment: (assignmentId: string) =>
    request<null>(`/v1/admin/roster/teaching-assignments/${assignmentId}`, {
      method: 'DELETE',
      headers: jsonHeaders(),
    }),
};

export function apiErrorMessage(body: ApiError, fallback: string): string {
  return body.error?.message ?? fallback;
}
