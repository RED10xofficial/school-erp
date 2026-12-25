import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import { pdfName } from '../../lib/share-pdf';

vi.mock('expo-file-system', () => ({}));
vi.mock('expo-print', () => ({}));
vi.mock('expo-sharing', () => ({}));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F37 — Exam timetable and report cards (mobile)', () => {
  it('makes a file name every phone accepts, and keeps Malayalam letters', () => {
    expect(pdfName(['Anjali Menon', 'Onam exam 1/2: "final"'])).toBe('Anjali Menon Onam exam 1 2 final.pdf');
    expect(pdfName(['അഞ്ജലി', 'ഓണപ്പരീക്ഷ'])).toBe('അഞ്ജലി ഓണപ്പരീക്ഷ.pdf');
    expect(pdfName(['../', ''])).toBe('report.pdf');
  });

  it('shows exam dates to parents and teachers, and report cards on the marks screen', () => {
    expect(read('../timetable/ParentTimetableScreen.tsx')).toContain('<ExamDatesSection');
    expect(read('../timetable/TeacherTimetableScreen.tsx')).toContain('forTeacher');
    expect(read('../marks/ParentMarksScreen.tsx')).toContain('<ReportCardsSection');
  });

  it('every string exists in English and Malayalam', () => {
    const phone = ['ExamDatesSection.tsx', 'ReportCardsSection.tsx', 'ReportCardScreen.tsx'].map(read);
    const office = [
      'ExamTimetablePage.tsx',
      'ExamSittingPanel.tsx',
      'ReportCardsPage.tsx',
      'ReportCardsClassPage.tsx',
      'ReportSettingsPanel.tsx',
      'ExamsPage.tsx',
    ].map((file) => read(`../../../../admin/src/routes/${file}`));
    const keys = [...[...phone, ...office].join('\n').matchAll(/'((?:parent|exams|admin|roster|common)\.[a-zA-Z._]+)'/g)].map(
      (m) => m[1]!,
    );
    for (const code of ['load', 'save', 'NOT_FOUND', 'OVERLAP', 'subject', 'date', 'times']) {
      keys.push(`admin.examTimetable.error.${code}`);
    }
    for (const code of ['load', 'save', 'print', 'NO_MARKS', 'APPROVED', 'CHANGED', 'NOT_PRINCIPAL', 'NOT_FOUND']) {
      keys.push(`admin.reportCards.error.${code}`);
    }
    for (const status of ['none', 'draft', 'approved']) {
      keys.push(`admin.reportCards.status.${status}`, `admin.reportCards.next.${status}`);
    }
    for (const action of ['approve', 'withdraw']) {
      keys.push(`admin.reportCards.confirm.${action}.title`, `admin.reportCards.confirm.${action}.body`);
    }
    expect(keys.length).toBeGreaterThan(80);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
