import { request } from './request';

/** A division id: the own one means they stay. */
export const LEAVE = 'leave';

export type Choices = {
  classes: Record<string, string>;
  /** Children who do something else than their class. */
  students: Record<string, string>;
  /** Only what changes; null: nobody. */
  class_teachers: Record<string, string | null>;
  /** By teaching assignment. */
  subject_teachers: Record<string, string | null>;
};

export type MoveCounts = { moving: number; leaving: number; staying: number };
export type YearDivision = { id: string; label: string; class_teacher_id: string | null };
export type YearStudent = { id: string; name: string; admission_no: string; division_id: string };
export type YearTeaching = { id: string; division_id: string; subject_name: string; teacher_id: string };

type Common = { from_year: string; to_year: string };
export type SchoolYearDraft = Common & {
  status: 'draft';
  saved: boolean;
  choices: Choices;
  divisions: YearDivision[];
  students: YearStudent[];
  teachers: { id: string; name: string }[];
  teaching: YearTeaching[];
};
export type SchoolYear =
  | SchoolYearDraft
  | (Common & { status: 'moving' | 'undoing'; progress: { done: number; total: number } })
  | (Common & { status: 'done'; finished: MoveCounts & { at: string; undo_until: string } });

export type MovePreview = MoveCounts & {
  teacher_changes: number;
  problems: { code: 'NO_CHOICE' | 'CLASS_GONE' | 'TEACHER_GONE' | 'TWO_CLASSES'; names: string[] }[];
  classes: { label: string; now: number; after: number }[];
};
export type LooseEnd = { student_id: string; name: string; unpaid_paise: number; bus: boolean };

const BASE = '/v1/admin/school-year';

export const schoolYearApi = {
  view: () => request<SchoolYear>(BASE),
  save: (to_year: string, choices: Choices) => request<{ ok: true }>(`${BASE}/plan`, 'PUT', { to_year, ...choices }),
  preview: () => request<MovePreview>(`${BASE}/preview`),
  /** What the leaving children still owe or use. Asked for in parts. */
  looseEnds: async () => {
    const rows: LooseEnd[] = [];
    for (let from: number | null = 0; from !== null; ) {
      const res: Awaited<ReturnType<typeof request<{ data: LooseEnd[]; next: number | null }>>> = await request(
        `${BASE}/leaving?from=${from}`,
      );
      if (!res.ok) return null;
      rows.push(...res.body.data);
      from = res.body.next;
    }
    return rows;
  },
  start: ({ moving, leaving, staying }: MoveCounts) =>
    request<{ ok: true }>(`${BASE}/start`, 'POST', { moving, leaving, staying }),
  continue: () => request<{ status: SchoolYear['status']; done: number; total: number }>(`${BASE}/continue`, 'POST'),
  undo: () => request<{ ok: true }>(`${BASE}/undo`, 'POST'),
};

const KNOWN_ERRORS = ['CLOSED', 'PROBLEMS', 'CHANGED', 'ATTENDANCE_TAKEN'];
export const yearError = (code?: string) =>
  `admin.schoolYear.error.${code && KNOWN_ERRORS.includes(code) ? code : 'save'}`;
