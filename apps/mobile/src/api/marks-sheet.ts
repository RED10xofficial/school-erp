import { sendBytes } from './files';
import { apiFetch } from './http';

/** F54 — the marks of one class and subject as an Excel file. */
export type SheetProblem = {
  row: number;
  name: string;
  error: 'NO_ADMISSION' | 'NOT_IN_CLASS' | 'DUPLICATE' | 'BAD_MARK' | 'LONG_REMARK';
};

export type SheetChange = {
  student_id: string;
  name: string;
  /** Null: no mark, for an absent child. */
  score: number | null;
  feedback: string | null;
  old_score: number | null;
  score_changed: boolean;
  /** Parents can see this mark already. */
  published: boolean;
};

export type SheetCheck = {
  title: string;
  /** The first line of the file, when it names another class, subject or exam. */
  other_sheet: string | null;
  problems: SheetProblem[];
  changes: SheetChange[];
  unchanged: number;
  without_mark: string[];
};

export type SheetScope = { assignmentId: string; definedExamId: string | null };

const MAX_BYTES = 2 * 1024 * 1024;
const FILE_ERRORS = ['BAD_FILE', 'NO_COLUMNS', 'EMPTY', 'TOO_MANY_ROWS', 'FILE_TOO_LARGE'];

const path = ({ assignmentId, definedExamId }: SheetScope, end = '') =>
  `/v1/teacher/marks/assignments/${encodeURIComponent(assignmentId)}/sheet${end}?defined_exam_id=${encodeURIComponent(definedExamId ?? 'adhoc')}`;

export async function downloadMarksSheet(scope: SheetScope, language: string): Promise<Uint8Array> {
  const res = await sendBytes(`${path(scope)}&lang=${language === 'ml' ? 'ml' : 'en'}`, { method: 'GET' });
  if (res.status !== 200) throw new Error(`sheet ${res.status}`);
  return res.bytes;
}

/** Never throws; `error` is the end of a text key. Nothing is saved yet. */
export async function checkMarksSheet(
  scope: SheetScope,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<{ ok: true; check: SheetCheck } | { ok: false; error: string }> {
  if (bytes.length > MAX_BYTES) return { ok: false, error: 'FILE_TOO_LARGE' };
  try {
    const res = await sendBytes(path(scope, '/check'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: bytes,
    });
    const body = JSON.parse(new TextDecoder().decode(res.bytes));
    if (res.status === 200) return { ok: true, check: body as SheetCheck };
    const code = (body as { error?: { code?: string } }).error?.code ?? '';
    return { ok: false, error: FILE_ERRORS.includes(code) ? code : 'read' };
  } catch {
    return { ok: false, error: 'read' };
  }
}

export function saveMarksSheetMobile(token: string, scope: SheetScope, changes: SheetChange[]) {
  const rows = changes.map(({ student_id, score, feedback }) => ({ student_id, score, feedback }));
  return apiFetch(path(scope), { method: 'PUT', body: JSON.stringify({ rows }) }, token);
}
