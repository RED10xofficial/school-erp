import { apiFetch } from './http';
import type { LinkedChildSummary } from './parent';

export type MarksStatus = 'draft' | 'published';

export type TeacherMarksAssignmentSummary = {
  assignment_id: string;
  class_id: string;
  division_id: string;
  subject_id: string;
  subject_name: string;
  class_label: string;
  draft_count: number;
  published_count: number;
};

export type TeacherMarksAssignmentPage = {
  data: TeacherMarksAssignmentSummary[];
};

export type MarksEntry = {
  student_id: string;
  assignment_id: string;
  score: number | null;
  feedback: string | null;
  status: MarksStatus;
  published_at: string | null;
  /** Null when nothing was saved for this child yet. */
  updated_at: string | null;
  student_display_name?: string;
};

export type TeacherMarksEntryPage = {
  assignment_id: string;
  class_id: string;
  division_id: string;
  subject_name: string;
  entries: MarksEntry[];
};

export type PublishMarksResult = {
  assignment_id: string;
  published_count: number;
  notified_count: number;
};

export type TeacherMarksClassOverview = {
  class_id: string;
  division_id: string;
  subjects: Array<{ subject_id: string; subject_name: string }>;
  students: Array<{
    student_id: string;
    display_name: string;
    cells: Array<{ subject_id: string; status: MarksStatus; score: number | null }>;
  }>;
};

export type LinkedContactMarksSubjectRow = {
  subject_id: string;
  subject_name: string;
  status: 'published' | 'not_published';
  score: number | null;
};

export type LinkedContactMarksPage = {
  student: LinkedChildSummary;
  subjects: LinkedContactMarksSubjectRow[];
};

export type LinkedContactMarkDetail = {
  student: LinkedChildSummary;
  subject_id: string;
  subject_name: string;
  score: number | null;
  feedback: string | null;
  status: 'published';
  published_at: string;
};

export async function listTeacherMarksAssignmentsMobile(token: string) {
  return apiFetch('/v1/teacher/marks/assignments', { method: 'GET' }, token);
}

/** `definedExamId` null = ad-hoc marks, as when saving. */
export async function listTeacherMarksEntriesMobile(
  token: string,
  assignmentId: string,
  definedExamId: string | null,
) {
  return apiFetch(
    `/v1/teacher/marks/assignments/${encodeURIComponent(assignmentId)}/entries?defined_exam_id=${encodeURIComponent(definedExamId ?? 'adhoc')}`,
    { method: 'GET' },
    token,
  );
}

export type DefinedExam = {
  id: string;
  name: string;
  sort_order: number;
  school_year: string;
};

export async function listTeacherDefinedExamsMobile(token: string) {
  return apiFetch('/v1/teacher/defined-exams', { method: 'GET' }, token);
}

export async function upsertTeacherMarksEntryMobile(
  token: string,
  assignmentId: string,
  studentId: string,
  payload: {
    score?: number | null;
    feedback?: string | null;
    defined_exam_id?: string | null;
  },
) {
  return apiFetch(
    `/v1/teacher/marks/assignments/${encodeURIComponent(assignmentId)}/entries/${encodeURIComponent(studentId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export async function publishTeacherMarksAssignmentMobile(
  token: string,
  assignmentId: string,
  payload?: { defined_exam_id: string | null },
) {
  return apiFetch(
    `/v1/teacher/marks/assignments/${encodeURIComponent(assignmentId)}/publish`,
    {
      method: 'POST',
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    },
    token,
  );
}

export type LinkedContactMarksExamSubject = {
  subject_id: string;
  subject_name: string;
  status: 'published' | 'not_published';
  score?: number;
};

export type LinkedContactMarksExamsPage = {
  student: { student_id: string; display_name: string; class_name: string; division_name: string };
  catalog: DefinedExam[];
  detail?: {
    defined_exam_id: string;
    name: string;
    subjects: LinkedContactMarksExamSubject[];
  };
  compare?: {
    exam_ids: string[];
    rows: Array<{
      subject_id: string;
      subject_name: string;
      cells: Array<{
        defined_exam_id: string;
        status: 'published' | 'not_published';
        score?: number;
      }>;
    }>;
  };
};

export async function getLinkedContactMarksExamsMobile(
  token: string,
  query?: { detail_exam_id?: string; exam_ids?: string[] },
) {
  const params = new URLSearchParams();
  if (query?.detail_exam_id) params.set('detail_exam_id', query.detail_exam_id);
  if (query?.exam_ids?.length) params.set('exam_ids', query.exam_ids.join(','));
  const qs = params.toString();
  return apiFetch(`/v1/linked-contact/marks/exams${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

export async function getTeacherMarksClassOverviewMobile(token: string) {
  return apiFetch('/v1/teacher/marks/class-overview', { method: 'GET' }, token);
}

export async function listLinkedContactMarksMobile(token: string) {
  return apiFetch('/v1/linked-contact/marks', { method: 'GET' }, token);
}

export async function getLinkedContactMarkDetailMobile(token: string, subjectId: string) {
  return apiFetch(
    `/v1/linked-contact/marks/${encodeURIComponent(subjectId)}`,
    { method: 'GET' },
    token,
  );
}
