import { apiFetch } from './http';

export type ExamRow = {
  subject_id: string;
  subject_name: string;
  class_id: string;
  class_name: string;
  date: string;
  start: string;
  end: string;
  note: string;
  /** Teachers only: they teach this subject in this class. */
  mine?: boolean;
};

/** Exams that are not over yet, the soonest first. `today` is the school's date. */
export type ExamDates = { today: string; data: { exam_id: string; name: string; rows: ExamRow[] }[] };

export type ReportCard = {
  exam_id: string;
  division_id: string;
  exam_name: string;
  school_year: string;
  class_label: string;
  subjects: { subject_id: string; subject_name: string; score: number | null; remark: string }[];
  total: number;
  out_of: number;
  percent: number | null;
  attendance: { present: number; marked: number; percent: number } | null;
  /** F54 — grades beyond exams; missing when the class has none. */
  grades?: { area_id: string; name: string; grade: string | null }[];
  approved_by_name: string;
};

const REPORTS = '/v1/linked-contact/report-cards';

export function getChildExamsMobile(token: string) {
  return apiFetch('/v1/linked-contact/exams', { method: 'GET' }, token);
}

export function getTeacherExamsMobile(token: string) {
  return apiFetch('/v1/teacher/exams', { method: 'GET' }, token);
}

export function getReportCardsMobile(token: string) {
  return apiFetch(REPORTS, { method: 'GET' }, token);
}

/** The printed card as a web page, which the phone turns into a PDF. */
export function getReportCardPageMobile(token: string, examId: string, divisionId: string, language: string) {
  const path = `${REPORTS}/${encodeURIComponent(examId)}/${encodeURIComponent(divisionId)}/print`;
  return apiFetch(`${path}?lang=${language === 'ml' ? 'ml' : 'en'}`, { method: 'GET' }, token);
}
