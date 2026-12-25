import { request } from './request';

// --- Exam timetable ---

export type ExamSitting = { subject_id: string; date: string; start: string; end: string; note: string };

export type ExamClass = {
  id: string;
  name: string;
  subjects: { id: string; name: string }[];
  /** By date and time. */
  sittings: ExamSitting[];
};

export type ExamTimetable = { exam: { id: string; name: string; school_year: string }; classes: ExamClass[] };

const TIMETABLES = '/v1/admin/exam-timetables';
const at = (...parts: string[]) => parts.map(encodeURIComponent).join('/');

export const examTimetableApi = {
  get: (examId: string) => request<ExamTimetable>(`${TIMETABLES}/${at(examId)}`),
  /** Replaces all exams of the class. */
  save: (examId: string, classId: string, sittings: ExamSitting[]) =>
    request<ExamTimetable>(`${TIMETABLES}/${at(examId, 'classes', classId)}`, 'PUT', { sittings }),
};

// --- Report cards ---

export type ReportStatus = 'none' | 'draft' | 'approved';

export type ReportClass = {
  division_id: string;
  class_label: string;
  status: ReportStatus;
  cards: number;
  /** Children with a subject without a mark. */
  incomplete: number;
};

export type ReportCard = {
  student_id: string;
  student_name: string;
  admission_no: string;
  subjects: { subject_id: string; subject_name: string; score: number | null }[];
  total: number;
  out_of: number;
  percent: number | null;
  attendance: { present: number; marked: number; percent: number } | null;
  /** F54 — grades beyond exams; missing when the class has none. */
  grades?: { area_id: string; name: string; grade: string | null }[];
};

export type ReportCards = {
  exam_name: string;
  class_label: string;
  status: ReportStatus;
  prepared_at: string | null;
  approved_at: string | null;
  approved_by_name: string;
  cards: ReportCard[];
};

// --- Grades beyond exams (F54) ---

export const GRADE_SCALES = ['A-E', 'A-C'] as const;
export type GradeScale = (typeof GRADE_SCALES)[number];
export type GradeSettings = { areas: { id: string; name: string }[]; scale: GradeScale };

const OTHER_GRADES = '/v1/admin/other-grades/settings';

export const otherGradesApi = {
  settings: () => request<GradeSettings>(OTHER_GRADES),
  /** An area without an id is new; one with an id keeps its grades when it is renamed. */
  save: (input: { areas: { id: string | null; name: string }[]; scale: GradeScale }) =>
    request<GradeSettings>(OTHER_GRADES, 'PUT', input),
};

export type ReportSettingsInput = { school_name: string; address: string; principal_user_id: string | null };

export type ReportSettings = ReportSettingsInput & {
  accounts: { user_id: string; name: string; email: string }[];
  /** The signed-in account is the principal's. */
  is_principal: boolean;
};

const REPORTS = '/v1/admin/report-cards';

export const reportCardsApi = {
  settings: () => request<ReportSettings>(`${REPORTS}/settings`),
  saveSettings: (input: ReportSettingsInput) => request<ReportSettings>(`${REPORTS}/settings`, 'PUT', input),
  classes: (examId: string) => request<{ data: ReportClass[] }>(`${REPORTS}/${at(examId)}`),
  cards: (examId: string, divisionId: string) => request<ReportCards>(`${REPORTS}/${at(examId, divisionId)}`),
  prepare: (examId: string, divisionId: string) =>
    request<ReportCards>(`${REPORTS}/${at(examId, divisionId)}/prepare`, 'POST'),
  /** `preparedAt`: the version on screen, so cards made again meanwhile are not approved unseen. */
  decide: (examId: string, divisionId: string, action: 'approve' | 'withdraw', preparedAt: string) =>
    request<ReportCards>(`${REPORTS}/${at(examId, divisionId)}/${action}`, 'POST', { prepared_at: preparedAt }),
  page: (examId: string, divisionId: string, language: string, studentId?: string) => {
    const query = new URLSearchParams({ lang: language, ...(studentId ? { student_id: studentId } : {}) });
    return request<{ html: string }>(`${REPORTS}/${at(examId, divisionId)}/print?${query}`);
  },
};
