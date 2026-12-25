/**
 * F54 — marks of one class and subject by spreadsheet. The teacher takes the class list as an Excel
 * file, fills it in and sends it back. The file is only checked first; the teacher then saves what
 * the check found. Saved marks are drafts, except where a mark was published already.
 */
import { readXlsx, writeXlsx } from '../../lib/xlsx';
import { getClass, getDivision, listStudentsInDivision, type StudentRecord } from '../roster/roster-store';
import { getDefinedExam } from './defined-exam-store';
import { listTeacherMarksEntries, type MarksScope } from './marks-store';

export type SheetLanguage = 'en' | 'ml';
export const MAX_SHEET_BYTES = 2 * 1024 * 1024;
export const MAX_SHEET_ROWS = 200;
export const MAX_REMARK = 500;

const LABELS = {
  en: {
    hint: 'Fill in the marks and save the file. An empty cell changes nothing. Write AB for a child who was absent.',
    heading: ['Admission number', 'Name', 'Marks (out of 100)', 'Remark'],
  },
  ml: {
    hint: 'മാർക്ക് എഴുതി ഫയൽ സേവ് ചെയ്യുക. ഒഴിഞ്ഞ കള്ളി ഒന്നും മാറ്റില്ല. പരീക്ഷയ്ക്ക് വരാത്ത കുട്ടിക്ക് AB എന്ന് എഴുതുക.',
    heading: ['അഡ്മിഷൻ നമ്പർ', 'പേര്', 'മാർക്ക് (100-ൽ)', 'അഭിപ്രായം'],
  },
};
const COLUMNS = {
  admission: /admission|അഡ്മിഷൻ/i,
  name: /name|പേര്/i,
  marks: /\bmarks?\b|score|മാർക്ക്/i,
  remark: /remark|feedback|comment|അഭിപ്രായം/i,
};
/** Titles are looked for in the first rows only. */
const HEADING_WITHIN = 10;

/** The first line of the file, which tells one class, subject and exam from another. */
async function sheetTitle(kv: KVNamespace, scope: MarksScope, page: { class_id: string; division_id: string; subject_name: string }) {
  const [klass, division, exam] = await Promise.all([
    getClass(kv, page.class_id),
    getDivision(kv, page.division_id),
    scope.definedExamId ? getDefinedExam(kv, scope.definedExamId) : null,
  ]);
  return [`${klass?.name ?? ''} ${division?.name ?? ''}`.trim(), page.subject_name, exam?.name]
    .filter(Boolean)
    .join(' · ');
}

async function classOf(kv: KVNamespace, scope: MarksScope) {
  const list = await listTeacherMarksEntries(kv, scope.userId, scope.assignmentId, scope.definedExamId);
  if (!list.ok) return list;
  const students = new Map(
    (await listStudentsInDivision(kv, list.page.division_id)).map((s): [string, StudentRecord] => [s.id, s]),
  );
  const rows = list.page.entries.map((entry) => ({ entry, student: students.get(entry.student_id)! }));
  return { ok: true as const, title: await sheetTitle(kv, scope, list.page), rows };
}

export async function marksSheet(kv: KVNamespace, scope: MarksScope, language: SheetLanguage) {
  const klass = await classOf(kv, scope);
  if (!klass.ok) return klass;
  const t = LABELS[language];
  const bytes = writeXlsx(
    [
      [klass.title],
      [t.hint],
      t.heading,
      ...klass.rows.map(({ entry, student }) => [student.admission_no, student.name, entry.score, entry.feedback]),
    ],
    { widths: [20, 32, 20, 48], boldRows: [1, 3] },
  );
  return { ok: true as const, bytes };
}

export type SheetRowError = 'NO_ADMISSION' | 'NOT_IN_CLASS' | 'DUPLICATE' | 'BAD_MARK' | 'LONG_REMARK';

export type SheetProblem = { row: number; name: string; error: SheetRowError };
export type SheetChange = {
  student_id: string;
  name: string;
  /** Null: no mark, for an absent child. */
  score: number | null;
  feedback: string | null;
  old_score: number | null;
  /** The mark itself changes, not only the remark. */
  score_changed: boolean;
  /** Parents can see this mark already, so they see the change at once. */
  published: boolean;
};

const same = (text: string) => text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
const ABSENT = new Set(['ab', 'abs', 'absent', 'a', '-', '–', 'ഹാജരില്ല']);

/** `undefined`: the cell is empty. Excel keeps 45.1 as 45.100000000000001, so the end is rounded off. */
function readMark(cell: string): { ok: true; score: number | null | undefined } | { ok: false } {
  const text = same(cell);
  if (!text) return { ok: true, score: undefined };
  if (ABSENT.has(text)) return { ok: true, score: null };
  if (!/^\d{1,3}([.,]\d+)?(e-?\d+)?$/.test(text)) return { ok: false };
  const score = Number(Number(text.replace(',', '.')).toFixed(6));
  return score <= 100 && Number(score.toFixed(2)) === score ? { ok: true, score } : { ok: false };
}

export type SheetCheck = {
  /** The first line of the file names another class, subject or exam. */
  other_sheet: string | null;
  title: string;
  problems: SheetProblem[];
  changes: SheetChange[];
  /** Children in the file whose row changes nothing. */
  unchanged: number;
  /** Children who have no mark after saving and are not noted as absent. */
  without_mark: string[];
};

type Fail<C extends string> = { ok: false; code: C };

/** Reads the filled file. Nothing is saved here. */
export async function checkMarksSheet(
  kv: KVNamespace,
  scope: MarksScope,
  bytes: Uint8Array,
): Promise<
  | { ok: true; check: SheetCheck }
  | Fail<'NOT_TEACHER' | 'NOT_ASSIGNED' | 'NOT_FOUND' | 'BAD_FILE' | 'NO_COLUMNS' | 'EMPTY' | 'TOO_MANY_ROWS'>
> {
  const klass = await classOf(kv, scope);
  if (!klass.ok) return klass;
  const sheet = await readXlsx(bytes);
  if (!sheet) return { ok: false, code: 'BAD_FILE' };

  const find = (cells: string[], pattern: RegExp) => cells.findIndex((c) => pattern.test(c.normalize('NFC')));
  const headingAt = sheet
    .slice(0, HEADING_WITHIN)
    .findIndex(({ cells }) => {
      const [admission, marks] = [find(cells, COLUMNS.admission), find(cells, COLUMNS.marks)];
      return admission >= 0 && marks >= 0 && admission !== marks;
    });
  if (headingAt < 0) return { ok: false, code: 'NO_COLUMNS' };
  const heading = sheet[headingAt]!.cells;
  const at = {
    admission: find(heading, COLUMNS.admission),
    name: find(heading, COLUMNS.name),
    marks: find(heading, COLUMNS.marks),
    remark: find(heading, COLUMNS.remark),
  };
  const rows = sheet.slice(headingAt + 1).map(({ row, cells }) => {
    const cell = (i: number) => (cells[i] ?? '').trim();
    return { row, admission: cell(at.admission), name: cell(at.name), mark: cell(at.marks), remark: cell(at.remark) };
  });
  const filled = rows.filter((r) => r.admission || r.mark || r.remark);
  if (filled.length === 0) return { ok: false, code: 'EMPTY' };
  if (filled.length > MAX_SHEET_ROWS) return { ok: false, code: 'TOO_MANY_ROWS' };

  const byAdmission = new Map(klass.rows.map((r) => [same(r.student.admission_no), r]));
  const times = new Map<string, number>();
  for (const r of filled) times.set(same(r.admission), (times.get(same(r.admission)) ?? 0) + 1);

  const problems: SheetProblem[] = [];
  const changes: SheetChange[] = [];
  const noMark = new Map(klass.rows.filter((r) => !r.entry.updated_at).map((r) => [r.student.id, r.student.name]));
  let unchanged = 0;
  for (const r of filled) {
    const child = byAdmission.get(same(r.admission));
    const mark = readMark(r.mark);
    const error: SheetRowError | null = !r.admission
      ? 'NO_ADMISSION'
      : !child
        ? 'NOT_IN_CLASS'
        : times.get(same(r.admission))! > 1
          ? 'DUPLICATE'
          : !mark.ok
            ? 'BAD_MARK'
            : r.remark.length > MAX_REMARK && r.remark !== child.entry.feedback
              ? 'LONG_REMARK'
              : null;
    if (error || !child || !mark.ok) {
      problems.push({ row: r.row, name: child?.student.name || r.name || r.admission, error: error! });
      continue;
    }
    const { entry, student } = child;
    const score = mark.score === undefined ? entry.score : mark.score;
    const feedback = r.remark || entry.feedback;
    if (mark.score !== undefined) noMark.delete(student.id);
    const score_changed = score !== entry.score || (mark.score === null && !entry.updated_at);
    if (!score_changed && feedback === entry.feedback) {
      unchanged += 1;
      continue;
    }
    changes.push({
      student_id: student.id,
      name: student.name,
      score,
      feedback,
      old_score: entry.score,
      score_changed,
      published: entry.status === 'published',
    });
  }

  const first = sheet[0]!.cells.find((c) => c.trim())?.trim() ?? '';
  const names = headingAt > 0 && first.includes(' · ') && same(first) !== same(klass.title);
  return {
    ok: true,
    check: {
      title: klass.title,
      other_sheet: names ? first.slice(0, 200) : null,
      problems,
      changes,
      unchanged,
      without_mark: [...noMark.values()],
    },
  };
}
