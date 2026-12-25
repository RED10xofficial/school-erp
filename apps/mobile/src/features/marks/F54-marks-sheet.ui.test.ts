import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import { checkMarksSheet } from '../../api/marks-sheet';
import { sendBytes } from '../../api/files';
import { fileName } from '../../lib/share-pdf';

vi.mock('expo-file-system', () => ({}));
vi.mock('expo-print', () => ({}));
vi.mock('expo-sharing', () => ({}));
vi.mock('../../api/files', () => ({ sendBytes: vi.fn() }));
vi.mock('../../api/http', () => ({ apiFetch: vi.fn() }));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');
const answer = (status: number, body: unknown) =>
  vi.mocked(sendBytes).mockResolvedValueOnce({ status, bytes: new TextEncoder().encode(JSON.stringify(body)) });

const SCOPE = { assignmentId: 'work 1', definedExamId: null };

describe('F54 — marks by spreadsheet and grades beyond exams (mobile)', () => {
  it('names the file after the class, subject and exam', () => {
    expect(fileName(['9 C', 'Maths', 'Term 1/2'], 'xlsx')).toBe('9 C Maths Term 1 2.xlsx');
  });

  it('asks the server to check the file, and tells what is wrong with it', async () => {
    answer(200, { title: 'x', changes: [] });
    expect(await checkMarksSheet(SCOPE, new Uint8Array(3))).toMatchObject({ ok: true, check: { title: 'x' } });
    expect(vi.mocked(sendBytes).mock.calls[0]![0]).toBe(
      '/v1/teacher/marks/assignments/work%201/sheet/check?defined_exam_id=adhoc',
    );
    answer(422, { error: { code: 'NO_COLUMNS' } });
    expect(await checkMarksSheet(SCOPE, new Uint8Array(3))).toEqual({ ok: false, error: 'NO_COLUMNS' });
    answer(500, { error: { code: 'SOMETHING' } });
    expect(await checkMarksSheet(SCOPE, new Uint8Array(3))).toEqual({ ok: false, error: 'read' });
    vi.mocked(sendBytes).mockRejectedValueOnce(new Error('offline'));
    expect(await checkMarksSheet(SCOPE, new Uint8Array(3))).toEqual({ ok: false, error: 'read' });
    // Too large: not even sent.
    const calls = vi.mocked(sendBytes).mock.calls.length;
    expect(await checkMarksSheet(SCOPE, new Uint8Array(2 * 1024 * 1024 + 1))).toEqual({ ok: false, error: 'FILE_TOO_LARGE' });
    expect(vi.mocked(sendBytes).mock.calls).toHaveLength(calls);
  });

  it('cannot save while a row is wrong', () => {
    const screen = read('TeacherMarksSheetScreen.tsx');
    expect(screen.indexOf('problems.length > 0 ?')).toBeLessThan(screen.indexOf('save(changes)'));
  });

  it('every string exists in English and Malayalam', () => {
    const files = [
      'TeacherMarksSheetScreen.tsx',
      'TeacherOtherGradesScreen.tsx',
      'TeacherMarksAssignmentsScreen.tsx',
      'TeacherMarksExamPickScreen.tsx',
      'TeacherMarksRosterScreen.tsx',
      '../exams/ReportCardScreen.tsx',
      '../../navigation/TeacherNavigator.tsx',
      '../../../../admin/src/routes/OtherGradesPanel.tsx',
      '../../../../admin/src/routes/ReportCardsClassPage.tsx',
    ];
    const keys = [
      ...files.map(read).join('\n').matchAll(/'((?:teacher|parent|admin|roster|common)\.[a-zA-Z0-9._]+)'/g),
    ].map((m) => m[1]!);
    for (const code of ['get', 'read', 'save', 'BAD_FILE', 'NO_COLUMNS', 'EMPTY', 'TOO_MANY_ROWS', 'FILE_TOO_LARGE']) {
      keys.push(`teacher.marksSheet.error.${code}`);
    }
    for (const code of ['NO_ADMISSION', 'NOT_IN_CLASS', 'DUPLICATE', 'BAD_MARK', 'LONG_REMARK']) {
      keys.push(`teacher.marksSheet.problem.${code}`);
    }
    keys.push('teacher.otherGrades.error.save', 'teacher.otherGrades.error.CHANGED');
    keys.push('teacher.otherGrades.report.draft', 'teacher.otherGrades.report.approved');
    for (const code of ['load', 'save', 'name', 'DUPLICATE_AREA', 'CHANGED']) keys.push(`admin.otherGrades.error.${code}`);
    for (const id of ['art', 'music', 'sports', 'work', 'habits', 'behaviour']) keys.push(`admin.otherGrades.suggested.${id}`);
    for (const scale of ['A-E', 'A-C']) keys.push(`admin.otherGrades.scale.${scale}`);
    expect(keys.length).toBeGreaterThan(90);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
