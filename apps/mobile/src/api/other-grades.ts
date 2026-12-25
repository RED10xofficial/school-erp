import { apiFetch } from './http';

/** F54 — grades beyond exams, given by the class teacher for one exam. */
export type ClassGrades = {
  exam_name: string;
  class_label: string;
  /** Named by the office; empty until it has done so. */
  areas: { id: string; name: string }[];
  letters: string[];
  report_status: 'none' | 'draft' | 'approved';
  /** `grades`: area id → letter; an area without a grade is left out. */
  students: { student_id: string; name: string; grades: Record<string, string> }[];
};

/** `null` takes a grade away. */
export type GradeChange = { student_id: string; grades: Record<string, string | null> };

const path = (examId: string) => `/v1/teacher/other-grades/${encodeURIComponent(examId)}`;

export function getClassGradesMobile(token: string, examId: string) {
  return apiFetch(path(examId), { method: 'GET' }, token);
}

export function saveClassGradesMobile(token: string, examId: string, students: GradeChange[]) {
  return apiFetch(path(examId), { method: 'PUT', body: JSON.stringify({ students }) }, token);
}
